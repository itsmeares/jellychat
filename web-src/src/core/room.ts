import type { EventRequest } from "./api";
import type { FoundGif } from "./giphy";
import type {
  ChatMessage,
  EventReaction,
  Gif,
  PlaybackNotice,
  ReplyTarget,
  RoomEvent,
  RoomInfo,
  SyncResponse,
  TimelineItem,
} from "./types";

export type RoomSignal =
  | { kind: "message"; event: RoomEvent; mine: boolean }
  | { kind: "reaction"; event: RoomEvent; mine: boolean }
  | { kind: "playback"; event: RoomEvent; mine: boolean }
  | { kind: "deleted"; id: string };

type RoomState = {
  room: RoomInfo | null;
  ready: boolean;
  items: TimelineItem[];
  typing: string[];
  lastSequence: number;
  roomVersion: string;
  /** The unsent message lives here, so it survives closing chat, opening settings and a locked room. */
  draft: string;
  reply: ChatMessage | null;
  /** The message the emoji picker is open for. */
  reacting: ChatMessage | null;
  /** The message whose text is in the draft. The draft from before comes back afterwards. */
  editing: {
    message: ChatMessage;
    draftBefore: string;
    status: "open" | "saving" | "failed";
  } | null;
  offline: boolean;
  /** Messages from others since this person last looked at chat. */
  unread: number;
  /** Profile picture tags by user id. People who left keep theirs, because their messages stay. */
  pictures: Record<string, string>;
};

const emptyState: RoomState = {
  room: null,
  ready: false,
  items: [],
  typing: [],
  lastSequence: 0,
  roomVersion: "",
  draft: "",
  reply: null,
  reacting: null,
  editing: null,
  offline: false,
  unread: 0,
  pictures: {},
};

export type RoomDeps = {
  send: (event: EventRequest) => Promise<RoomEvent>;
  react: (eventId: string, emoji: string, active: boolean) => Promise<RoomEvent>;
  edit: (eventId: string, text: string) => Promise<RoomEvent>;
  remove: (eventId: string) => Promise<RoomEvent>;
  selfUserId: () => string;
  now?: () => number;
  makeId?: () => string;
};

const groupWindowMs = 3 * 60 * 1000;
const typingTtlMs = 6000;
const typingThrottleMs = 3000;
const reactionFreshMs = 10000;
const maxTimelineEvents = 300;

function defaultId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function previewOf(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 140);
}

/** One row for someone skipping ahead in steps, and for several clients asking for the same next episode. */
function repeats(previous: PlaybackNotice, next: PlaybackNotice): boolean {
  if (previous.action !== next.action) return false;
  if (next.action === "seek") return previous.userName === next.userName;
  return next.action === "next" && previous.itemName === next.itemName;
}

export class RoomStore {
  private state: RoomState = emptyState;
  private readonly listeners = new Set<() => void>();
  private readonly signalListeners = new Set<(signal: RoomSignal) => void>();
  private events: RoomEvent[] = [];
  private pending: ChatMessage[] = [];
  private readonly revisions = new Map<string, number>();
  private typingUntil = new Map<string, { name: string; until: number }>();
  private typingTimer: ReturnType<typeof setTimeout> | null = null;
  private lastTypingSentAt = 0;
  private iAmTyping = false;
  private groupId = "";
  private firstSync = true;
  private looking = false;
  private unreadFrom = Infinity;
  /** The first unread message. The "New messages" line stays above it while they read. */
  private newFrom = "";
  private resending = false;
  private resendAgain = false;
  private readonly now: () => number;
  private readonly makeId: () => string;

  constructor(private readonly deps: RoomDeps) {
    this.now = deps.now || Date.now;
    this.makeId = deps.makeId || defaultId;
  }

  getState = (): RoomState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  onSignal(listener: (signal: RoomSignal) => void): () => void {
    this.signalListeners.add(listener);
    return () => this.signalListeners.delete(listener);
  }

  applySync(response: SyncResponse, advance = true): void {
    const room = response.room;
    const nextGroup = room.inGroup ? room.groupId : "";
    if (nextGroup !== this.groupId) {
      this.groupId = nextGroup;
      this.events = [];
      this.pending = [];
      this.revisions.clear();
      this.typingUntil.clear();
      this.firstSync = true;
      this.unreadFrom = Infinity;
      this.newFrom = "";
      this.state = {
        ...this.state,
        lastSequence: 0,
        reply: null,
        reacting: null,
        editing: null,
        draft: this.state.editing?.draftBefore ?? this.state.draft,
      };
    }

    const backlog = this.firstSync;
    this.firstSync = false;
    let lastSequence = this.state.lastSequence;
    const seen = new Set(this.events.map((event) => this.keyOf(event)));
    const signals: RoomSignal[] = [];

    response.events.forEach((event) => {
      if (advance) {
        lastSequence = Math.max(lastSequence, event.sequence);
      }
      const mine = this.isMine(event.userId);
      if (event.type === "typing.update") {
        this.applyTyping(event, mine);
        return;
      }
      if (event.type === "message.update") {
        this.applyUpdate(event);
        if (event.deleted) signals.push({ kind: "deleted", id: event.id });
        return;
      }
      const key = this.keyOf(event);
      if (seen.has(key)) {
        return;
      }
      seen.add(key);
      if (event.type === "reaction.emoji") {
        const fresh = this.now() - Date.parse(event.createdAt) < reactionFreshMs;
        if (!backlog || fresh) {
          signals.push({ kind: "reaction", event, mine });
        }
        return;
      }
      this.events.push(event);
      if (event.clientEventId) {
        this.pending = this.pending.filter(
          (message) => message.key !== "client:" + event.clientEventId,
        );
      }
      if (!backlog) {
        if (event.type === "chat.message") {
          signals.push({ kind: "message", event, mine });
          if (!mine && !this.looking && this.unreadFrom === Infinity) {
            this.unreadFrom = event.sequence;
            this.newFrom = key;
          }
        } else if (event.type.startsWith("playback.")) {
          signals.push({ kind: "playback", event, mine });
        }
      }
    });

    this.events.sort((a, b) => a.sequence - b.sequence);
    if (this.events.length > maxTimelineEvents) {
      this.events = this.events.slice(-maxTimelineEvents);
    }
    const pictures = { ...this.state.pictures };
    room.people.forEach((person) => {
      if (person.picture) pictures[person.id] = person.picture;
    });
    this.state = {
      ...this.state,
      room,
      pictures,
      ready: true,
      lastSequence,
      roomVersion: response.roomVersion,
    };
    this.rebuild();
    signals.forEach((signal) => this.signalListeners.forEach((listener) => listener(signal)));
  }

  /** Drop everything tied to the previous signed-in account. */
  reset(): void {
    this.events = [];
    this.pending = [];
    this.revisions.clear();
    this.typingUntil.clear();
    this.groupId = "";
    this.firstSync = true;
    this.unreadFrom = Infinity;
    this.iAmTyping = false;
    this.state = emptyState;
    this.emit();
  }

  /** Whether chat is open in a tab that is on screen. */
  setLooking(looking: boolean): void {
    if (looking === this.looking) {
      return;
    }
    this.looking = looking;
    if (looking) this.unreadFrom = Infinity;
    else this.newFrom = "";
    this.rebuild();
  }

  setRoom(room: RoomInfo): void {
    this.state = { ...this.state, room };
    this.emit();
  }

  setDraft = (draft: string): void => {
    this.state = { ...this.state, draft };
    this.emit();
  };

  setReply = (reply: ChatMessage | null): void => {
    this.state = { ...this.state, reply };
    this.emit();
  };

  setEditing = (message: ChatMessage | null): void => {
    const draftBefore = this.state.editing?.draftBefore ?? this.state.draft;
    this.state = message
      ? {
          ...this.state,
          editing: { message, draftBefore, status: "open" },
          draft: message.text,
          reply: null,
          reacting: null,
        }
      : { ...this.state, editing: null, draft: draftBefore };
    this.emit();
  };

  /** Start editing my newest message, like the up arrow does in other chat apps. */
  editLast(): void {
    const messages = this.state.items.flatMap((item) =>
      item.kind === "group" && item.mine ? item.messages : [],
    );
    const last = messages.filter((message) => message.status === "sent" && !message.gif).pop();
    if (last) this.setEditing(last);
  }

  private async saveEdit(message: ChatMessage, text: string): Promise<void> {
    if (text === message.text) {
      this.setEditing(null);
      return;
    }
    const setStatus = (status: "saving" | "failed") => {
      if (this.state.editing?.message.id !== message.id) return;
      this.state = { ...this.state, editing: { ...this.state.editing, status } };
      this.emit();
    };
    setStatus("saving");
    try {
      this.applyUpdate(await this.deps.edit(message.id, text));
      if (this.state.editing?.message.id === message.id) this.setEditing(null);
      this.rebuild();
    } catch {
      setStatus("failed");
    }
  }

  /** Hide the message at once. It comes back when the server refuses. */
  removeMessage = async (messageId: string): Promise<void> => {
    const event = this.events.find((item) => item.id === messageId);
    if (!event) {
      return;
    }
    const revision = this.revisions.get(messageId);
    event.deleted = true;
    this.rebuild();
    try {
      this.applyUpdate(await this.deps.remove(messageId));
    } catch {
      // The room owner may have deleted it at the same moment. That news wins over this refusal.
      if (this.revisions.get(messageId) === revision) event.deleted = false;
    }
    this.rebuild();
  };

  setReacting = (reacting: ChatMessage | null): void => {
    this.state = { ...this.state, reacting };
    this.emit();
  };

  setOffline(offline: boolean): void {
    if (offline === this.state.offline) {
      return;
    }
    this.state = { ...this.state, offline };
    this.emit();
    if (!offline) {
      void this.resendFailed();
    }
  }

  /** Send the draft, with the reply it belongs to. */
  async sendDraft(): Promise<void> {
    const trimmed = this.state.draft.trim();
    if (!trimmed) {
      return;
    }
    if (this.state.editing) {
      if (this.state.editing.status !== "saving") {
        this.stopTyping();
        await this.saveEdit(this.state.editing.message, trimmed);
      }
      return;
    }
    this.state = { ...this.state, draft: "" };
    this.stopTyping();
    await this.post(trimmed, null);
  }

  /** Send a GIF at once. A half-written message stays in the field. */
  sendGif({ title, url, width, height }: FoundGif): Promise<void> {
    return this.post(title, { url, width, height });
  }

  private async post(text: string, gif: Gif | null): Promise<void> {
    const replyTo = this.state.reply;
    const clientEventId = this.makeId();
    const reply: ReplyTarget | null = replyTo
      ? {
          eventId: replyTo.id || replyTo.key,
          userId: replyTo.userId,
          userName: replyTo.userName,
          messagePreview: previewOf(replyTo.text),
          createdAt: replyTo.createdAt,
        }
      : null;
    const message: ChatMessage = {
      key: "client:" + clientEventId,
      id: "",
      userId: this.deps.selfUserId(),
      userName: this.state.room?.people.find((person) => this.isMine(person.id))?.name || "You",
      text,
      gif,
      createdAt: new Date(this.now()).toISOString(),
      replyTo: reply,
      mine: true,
      edited: false,
      reactions: [],
      status: "sending",
    };
    this.pending.push(message);
    this.state = { ...this.state, reply: null };
    this.newFrom = "";
    this.rebuild();
    await this.deliver(message, clientEventId);
  }

  private async resendFailed(): Promise<void> {
    if (this.resending) {
      this.resendAgain = true;
      return;
    }
    this.resending = true;
    do {
      this.resendAgain = false;
      for (const message of this.pending.filter((item) => item.status === "failed")) {
        await this.retry(message.key);
        if (message.status === "failed") break;
      }
    } while (this.resendAgain);
    this.resending = false;
  }

  retry = async (key: string): Promise<void> => {
    const message = this.pending.find((item) => item.key === key);
    if (!message || message.status !== "failed") {
      return;
    }
    message.status = "sending";
    this.rebuild();
    await this.deliver(message, key.replace("client:", ""));
  };

  private async deliver(message: ChatMessage, clientEventId: string): Promise<void> {
    const startedOffline = this.state.offline;
    try {
      const stored = await this.deps.send({
        type: "chat.message",
        groupId: this.groupId,
        clientEventId,
        text: message.text,
        gif: message.gif || undefined,
        replyTo: message.replyTo || undefined,
      });
      this.applySync(
        { room: this.state.room!, roomVersion: this.state.roomVersion, events: [stored] },
        false,
      );
    } catch {
      message.status = "failed";
      this.rebuild();
      // The connection came back while this was still failing, so the resend missed it.
      if (startedOffline && !this.state.offline) void this.resendFailed();
    }
  }

  /** Put my emoji on a message, or take it off when it is already there. It shows at once and is undone when the server refuses. */
  toggleReaction = async (messageId: string, emoji: string): Promise<void> => {
    const event = this.events.find((item) => item.id === messageId);
    if (!event) {
      return;
    }
    const self = this.deps.selfUserId();
    const before = event.reactions;
    const existing = before.find((reaction) => reaction.emoji === emoji);
    const active = !existing?.users.some((user) => user.id === self);
    const me = { id: self, name: "You" };
    event.reactions = existing
      ? before
          .map((reaction) =>
            reaction !== existing
              ? reaction
              : {
                  emoji,
                  users: active
                    ? [...reaction.users, me]
                    : reaction.users.filter((user) => user.id !== self),
                },
          )
          .filter((reaction) => reaction.users.length > 0)
      : [...before, { emoji, users: [me] }];
    const shown = event.reactions;
    this.rebuild();
    try {
      this.applyUpdate(await this.deps.react(messageId, emoji, active));
    } catch {
      if (event.reactions === shown) event.reactions = before;
    }
    this.rebuild();
  };

  private applyUpdate(update: RoomEvent): void {
    const event = this.events.find((item) => item.id === update.id);
    // Answers can arrive out of order, and an older one must not undo a newer one.
    if (!event || update.sequence < (this.revisions.get(event.id) ?? 0)) {
      return;
    }
    this.revisions.set(event.id, update.sequence);
    Object.assign(event, {
      text: update.text,
      gif: update.gif,
      replyTo: update.replyTo,
      reactions: update.reactions,
      edited: update.edited,
      deleted: update.deleted,
    });
    if (update.deleted) {
      if (this.state.editing?.message.id === event.id) this.setEditing(null);
      const keep = (message: ChatMessage | null) => (message?.id === event.id ? null : message);
      this.state = {
        ...this.state,
        reply: keep(this.state.reply),
        reacting: keep(this.state.reacting),
      };
    }
  }

  async sendReaction(emoji: string): Promise<void> {
    try {
      await this.deps.send({ type: "reaction.emoji", emoji, clientEventId: this.makeId() });
    } catch {
      /* a lost reaction is not worth an error */
    }
  }

  notifyTyping(): void {
    const at = this.now();
    if (this.iAmTyping && at - this.lastTypingSentAt < typingThrottleMs) {
      return;
    }
    this.iAmTyping = true;
    this.lastTypingSentAt = at;
    void this.deps.send({ type: "typing.update", isTyping: true }).catch(() => undefined);
  }

  stopTyping(): void {
    if (!this.iAmTyping) {
      return;
    }
    this.iAmTyping = false;
    void this.deps.send({ type: "typing.update", isTyping: false }).catch(() => undefined);
  }

  private applyTyping(event: RoomEvent, mine: boolean): void {
    if (mine) {
      return;
    }
    if (event.isTyping) {
      this.typingUntil.set(event.userId, {
        name: event.userName,
        until: this.now() + typingTtlMs,
      });
    } else {
      this.typingUntil.delete(event.userId);
    }
    this.scheduleTypingExpiry();
  }

  private scheduleTypingExpiry(): void {
    if (this.typingTimer) {
      clearTimeout(this.typingTimer);
      this.typingTimer = null;
    }
    const nextExpiry = Math.min(...Array.from(this.typingUntil.values(), (entry) => entry.until));
    if (Number.isFinite(nextExpiry)) {
      this.typingTimer = setTimeout(
        () => {
          const at = this.now();
          this.typingUntil.forEach(
            (entry, key) => entry.until <= at && this.typingUntil.delete(key),
          );
          this.scheduleTypingExpiry();
          this.rebuild();
        },
        Math.max(50, nextExpiry - this.now()),
      );
    }
  }

  private isMine(userId: string): boolean {
    const self = this.deps.selfUserId();
    return !!self && userId === self;
  }

  private showReaction({ emoji, users }: EventReaction): ChatMessage["reactions"][number] {
    return {
      emoji,
      names: users.map((user) => (this.isMine(user.id) ? "You" : user.name)),
      mine: users.some((user) => this.isMine(user.id)),
    };
  }

  private keyOf(event: RoomEvent): string {
    return event.clientEventId ? "client:" + event.clientEventId : "sequence:" + event.sequence;
  }

  private rebuild(): void {
    const items: TimelineItem[] = [];
    let group: Extract<TimelineItem, { kind: "group" }> | null = null;
    const push = (message: ChatMessage) => {
      const last = group ? group.messages[group.messages.length - 1] : null;
      const gap = last ? Date.parse(message.createdAt) - Date.parse(last.createdAt) : 0;
      if (
        !group ||
        group.userId !== message.userId ||
        gap > groupWindowMs ||
        group.mine !== message.mine ||
        message.key === this.newFrom
      ) {
        if (message.key === this.newFrom) items.push({ kind: "new", key: "new" });
        group = {
          kind: "group",
          key: "group:" + message.key,
          userId: message.userId,
          userName: message.userName,
          mine: message.mine,
          createdAt: message.createdAt,
          messages: [],
        };
        items.push(group);
      }
      group.messages.push(message);
    };

    this.events.forEach((event) => {
      if (event.type === "chat.message") {
        if (event.deleted) return;
        push({
          key: this.keyOf(event),
          id: event.id,
          userId: event.userId,
          userName: event.userName || "Someone",
          text: event.text,
          gif: event.gif,
          createdAt: event.createdAt,
          replyTo: event.replyTo,
          mine: this.isMine(event.userId),
          edited: event.edited,
          reactions: event.reactions.map((reaction) => this.showReaction(reaction)),
          status: "sent",
        });
      } else if (event.type.startsWith("playback.") && event.playbackAction) {
        group = null;
        const notice: PlaybackNotice = {
          key: this.keyOf(event),
          userName: event.userName || "Someone",
          createdAt: event.createdAt,
          action: event.playbackAction,
          itemName: event.itemName,
          toTicks: event.toTicks,
        };
        const previous = items[items.length - 1];
        if (previous?.kind === "playback" && repeats(previous.notice, notice)) items.pop();
        items.push({ kind: "playback", key: notice.key, notice });
      }
    });
    this.pending.forEach(push);

    const unread = this.events.filter(
      (event) =>
        event.type === "chat.message" &&
        !event.deleted &&
        event.sequence >= this.unreadFrom &&
        !this.isMine(event.userId),
    ).length;
    if (!unread) this.unreadFrom = Infinity;
    this.state = {
      ...this.state,
      items,
      unread,
      typing: Array.from(this.typingUntil.values(), (entry) => entry.name),
    };
    this.emit();
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }
}
