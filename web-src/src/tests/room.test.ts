import { describe, expect, it, vi } from "vitest";
import { RoomStore } from "../core/room";
import type { RoomEvent, RoomInfo, SyncResponse } from "../core/types";

const room: RoomInfo = {
  inGroup: true,
  groupId: "g1",
  groupName: "Night",
  sessionId: "s",
  people: [
    { id: "me", name: "maya", owner: true, waiting: false, picture: "" },
    { id: "bob", name: "Bob", owner: false, waiting: false, picture: "" },
  ],
  passwordProtected: false,
  authorized: true,
  isOwner: true,
};

function event(partial: Partial<RoomEvent>): RoomEvent {
  return {
    id: "e" + (partial.sequence ?? 1),
    sequence: 1,
    type: "chat.message",
    userId: "bob",
    userName: "Bob",
    createdAt: new Date().toISOString(),
    text: "hi",
    gif: null,
    replyTo: null,
    emoji: "",
    reactions: [],
    edited: false,
    deleted: false,
    playbackAction: "",
    toTicks: null,
    positionSeconds: null,
    itemName: "",
    clientEventId: "",
    isTyping: null,
    ...partial,
  };
}

function sync(events: RoomEvent[], groupRoom = room): SyncResponse {
  return { room: groupRoom, roomVersion: "v", events };
}

function store(send = vi.fn(), react = vi.fn(), change = { edit: vi.fn(), remove: vi.fn() }) {
  return new RoomStore({
    send,
    react,
    ...change,
    selfUserId: () => "me",
    makeId: (() => {
      let n = 0;
      return () => "c" + ++n;
    })(),
  });
}

function say(s: RoomStore, text: string) {
  s.setDraft(text);
  return s.sendDraft();
}

describe("RoomStore", () => {
  it("groups messages from the same person close together", () => {
    const s = store();
    s.applySync(
      sync([
        event({ sequence: 1 }),
        event({ sequence: 2, text: "again" }),
        event({ sequence: 3, userId: "cat", userName: "Cat" }),
      ]),
    );
    const items = s.getState().items;
    expect(items).toHaveLength(2);
    expect((items[0] as { messages: unknown[] }).messages).toHaveLength(2);
  });

  it("merges skipping ahead in steps and repeated next episode rows", () => {
    const s = store();
    const row = (
      sequence: number,
      action: RoomEvent["playbackAction"],
      more: Partial<RoomEvent> = {},
    ) => event({ sequence, type: "playback." + action, playbackAction: action, ...more });
    s.applySync(
      sync([
        row(1, "seek", { toTicks: 10 }),
        row(2, "seek", { toTicks: 20 }),
        row(3, "seek", { userId: "cat", userName: "Cat" }),
        row(4, "next", { itemName: "Two" }),
        row(5, "next", { itemName: "Two", userName: "Cat" }),
        row(6, "next", { itemName: "Three" }),
        row(7, "pause"),
        row(8, "pause"),
      ]),
    );
    const rows = s
      .getState()
      .items.map((item) =>
        item.kind === "playback"
          ? [item.notice.action, item.notice.toTicks, item.notice.itemName]
          : [],
      );
    expect(rows).toEqual([
      ["seek", 20, ""],
      ["seek", null, ""],
      ["next", null, "Two"],
      ["next", null, "Three"],
      ["pause", null, ""],
      ["pause", null, ""],
    ]);
  });

  it("counts what others wrote while chat was closed and marks where it starts", () => {
    const s = store();
    const kinds = () => s.getState().items.map((item) => item.kind);
    s.applySync(sync([event({ sequence: 1 })]));
    expect([s.getState().unread, kinds()]).toEqual([0, ["group"]]);
    s.applySync(
      sync([event({ sequence: 2, userId: "me" }), event({ sequence: 3 }), event({ sequence: 4 })]),
    );
    expect([s.getState().unread, kinds()]).toEqual([2, ["group", "group", "new", "group"]]);
    s.applySync(sync([event({ id: "e4", sequence: 5, type: "message.update", deleted: true })]));
    expect(s.getState().unread).toBe(1);
    s.setLooking(true);
    s.applySync(sync([event({ sequence: 6 })]));
    expect([s.getState().unread, kinds()]).toEqual([0, ["group", "group", "new", "group"]]);
    s.setLooking(false);
    expect(kinds()).not.toContain("new");
  });

  it("sends a GIF with its title and leaves the draft alone", async () => {
    const gif = { url: "https://media1.giphy.com/a.webp", width: 200, height: 100 };
    const send = vi.fn(async (request) =>
      event({
        sequence: 1,
        userId: "me",
        text: request.text,
        gif: request.gif,
        clientEventId: request.clientEventId,
      }),
    );
    const s = store(send);
    s.applySync(sync([]));
    s.setDraft("half");
    await s.sendGif({ id: "a", title: "Happy Dance GIF", ...gif });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "chat.message", text: "Happy Dance GIF", gif }),
    );
    expect(s.getState().draft).toBe("half");
    expect(s.getState().items[0]).toMatchObject({ messages: [{ gif, status: "sent" }] });
    s.setDraft("");
    s.editLast();
    expect(s.getState().editing).toBeNull();
  });

  it("does not duplicate events seen twice", () => {
    const s = store();
    s.applySync(sync([event({ sequence: 1 })]));
    s.applySync(sync([event({ sequence: 1 })]));
    expect(s.getState().items).toHaveLength(1);
    expect(s.getState().lastSequence).toBe(1);
  });

  it("shows a sent message at once and replaces it with the stored one", async () => {
    const stored = event({
      sequence: 5,
      userId: "me",
      userName: "Me",
      text: "hello",
      clientEventId: "c1",
    });
    const send = vi.fn().mockResolvedValue(stored);
    const s = store(send);
    s.applySync(sync([]));
    const pending = say(s, "hello");
    expect(
      (s.getState().items[0] as { messages: Array<{ status: string }> }).messages[0].status,
    ).toBe("sending");
    await pending;
    const group = s.getState().items[0];
    expect((group as { messages: unknown[] }).messages).toHaveLength(1);
    expect(group.kind === "group" && group.messages[0].status).toBe("sent");
  });

  it("does not move the sync cursor when a send completes", async () => {
    const send = vi
      .fn()
      .mockResolvedValue(event({ sequence: 9, userId: "me", text: "hello", clientEventId: "c1" }));
    const s = store(send);
    s.applySync(sync([event({ sequence: 1 })]));
    await say(s, "hello");
    expect(s.getState().lastSequence).toBe(1);
    s.applySync(
      sync([
        event({ sequence: 5, text: "earlier" }),
        event({ sequence: 9, userId: "me", text: "hello", clientEventId: "c1" }),
      ]),
    );
    expect(s.getState().lastSequence).toBe(9);
    const group = s
      .getState()
      .items.flatMap((item) => (item.kind === "group" ? item.messages : []));
    expect(group.map((message) => message.text)).toEqual(["hi", "earlier", "hello"]);
  });

  it("marks a failed message and retries it", async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error("x"))
      .mockResolvedValueOnce(event({ sequence: 2, userId: "me", text: "yo", clientEventId: "c1" }));
    const s = store(send);
    s.applySync(sync([]));
    await say(s, "yo");
    const failed = s.getState().items[0];
    expect(failed.kind === "group" && failed.messages[0].status).toBe("failed");
    await s.retry("client:c1");
    const done = s.getState().items[0];
    expect(done.kind === "group" && done.messages[0].status).toBe("sent");
  });

  it("does not signal old messages on the first sync, but signals new ones", () => {
    const s = store();
    const seen: string[] = [];
    s.onSignal((signal) => seen.push(signal.kind));
    s.applySync(sync([event({ sequence: 1 })]));
    expect(seen).toEqual([]);
    s.applySync(sync([event({ sequence: 2 })]));
    expect(seen).toEqual(["message"]);
  });

  const reactionsOf = (s: RoomStore) =>
    s
      .getState()
      .items.flatMap((item) => (item.kind === "group" ? item.messages : []))
      .map((message) => message.reactions);
  const heart = (...ids: string[]) => [{ emoji: "❤️", users: ids.map((id) => ({ id, name: id })) }];

  it("keeps reactions on their message and does not add a row for them", () => {
    const s = store();
    s.applySync(
      sync([
        event({ sequence: 1 }),
        event({
          sequence: 2,
          id: "e1",
          type: "message.update",
          reactions: heart("bob", "me"),
        }),
      ]),
    );
    expect(reactionsOf(s)).toEqual([[{ emoji: "❤️", names: ["bob", "You"], mine: true }]]);
    expect(s.getState().lastSequence).toBe(2);
    s.applySync(sync([event({ sequence: 3, id: "e1", type: "message.update", reactions: [] })]));
    expect(reactionsOf(s)).toEqual([[]]);
  });

  it("shows my reaction at once and takes it back when the server refuses", async () => {
    let refuse: (error: Error) => void = () => undefined;
    const react = vi.fn(
      () =>
        new Promise((_, reject) => {
          refuse = reject;
        }),
    );
    const s = store(vi.fn(), react);
    s.applySync(sync([event({ sequence: 1 })]));
    const done = s.toggleReaction("e1", "❤️");
    expect(react).toHaveBeenCalledWith("e1", "❤️", true);
    expect(reactionsOf(s)[0]).toEqual([{ emoji: "❤️", names: ["You"], mine: true }]);
    refuse(new Error("offline"));
    await done;
    expect(reactionsOf(s)[0]).toEqual([]);
  });

  it("does not let a late answer undo a newer reaction", async () => {
    const answers: ((value: RoomEvent) => void)[] = [];
    const s = store(
      vi.fn(),
      vi.fn(() => new Promise((resolve) => answers.push(resolve))),
    );
    s.applySync(sync([event({ sequence: 1 })]));
    const done = s.toggleReaction("e1", "❤️");
    s.applySync(
      sync([
        event({
          sequence: 5,
          id: "e1",
          type: "message.update",
          reactions: heart("me", "bob"),
        }),
      ]),
    );
    answers[0](event({ sequence: 4, id: "e1", type: "message.update", reactions: heart("me") }));
    await done;
    expect(reactionsOf(s)[0][0].names).toEqual(["You", "bob"]);
  });

  it("shows my real name on a message that is still being sent", () => {
    const s = store(vi.fn(() => new Promise(() => undefined)));
    s.applySync(sync([]));
    s.setDraft("on my way");
    void s.sendDraft();
    expect(s.getState().items).toMatchObject([
      { kind: "group", userName: "maya", messages: [{ status: "sending" }] },
    ]);
  });

  const texts = (s: RoomStore) =>
    s
      .getState()
      .items.flatMap((item) => (item.kind === "group" ? item.messages : []))
      .map((message) => message.text);

  it("edits a message and gives the unsent draft back", async () => {
    const edit = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(
        event({
          sequence: 3,
          id: "e1",
          type: "message.update",
          userId: "me",
          text: "fixed",
          edited: true,
        }),
      );
    const s = store(vi.fn(), vi.fn(), { edit, remove: vi.fn() });
    s.applySync(sync([event({ sequence: 1, userId: "me", text: "typo" })]));
    s.setDraft("half written");
    s.editLast();
    expect(s.getState().draft).toBe("typo");
    s.setDraft("fixed");
    await s.sendDraft();
    expect(s.getState().editing?.status).toBe("failed");
    expect(s.getState().draft).toBe("fixed");
    await s.sendDraft();
    expect(texts(s)).toEqual(["fixed"]);
    expect(s.getState()).toMatchObject({ editing: null, draft: "half written" });
  });

  it("hides a deleted message for everyone and brings it back when the server refuses", async () => {
    const remove = vi
      .fn()
      .mockRejectedValueOnce(new Error("no"))
      .mockResolvedValue(
        event({ sequence: 4, id: "e1", type: "message.update", text: "", deleted: true }),
      );
    const s = store(vi.fn(), vi.fn(), { edit: vi.fn(), remove });
    s.applySync(sync([event({ sequence: 1, text: "one" }), event({ sequence: 2, text: "two" })]));
    const refused = s.removeMessage("e1");
    expect(texts(s)).toEqual(["two"]);
    await refused;
    expect(texts(s)).toEqual(["one", "two"]);
    await s.removeMessage("e1");
    expect(texts(s)).toEqual(["two"]);
  });

  it("stops a reply to a message that someone deletes", () => {
    const s = store();
    const signals: string[] = [];
    s.onSignal((signal) => signals.push(signal.kind));
    s.applySync(sync([event({ sequence: 1 })]));
    const item = s.getState().items[0];
    s.setReply(item.kind === "group" ? item.messages[0] : null);
    s.applySync(
      sync([event({ sequence: 2, id: "e1", type: "message.update", text: "", deleted: true })]),
    );
    expect(s.getState()).toMatchObject({ reply: null, items: [] });
    expect(signals).toEqual(["deleted"]);
  });

  it("ignores stale reactions in the backlog", () => {
    const s = store();
    const seen: string[] = [];
    s.onSignal((signal) => seen.push(signal.kind));
    s.applySync(
      sync([
        event({
          sequence: 1,
          type: "reaction.emoji",
          emoji: "🔥",
          createdAt: new Date(Date.now() - 60000).toISOString(),
        }),
      ]),
    );
    expect(seen).toEqual([]);
  });

  it("keeps a message deleted when the room owner was faster", async () => {
    let refuse: (error: Error) => void = () => undefined;
    const remove = vi.fn(
      () =>
        new Promise<RoomEvent>((_, reject) => {
          refuse = reject;
        }),
    );
    const s = store(vi.fn(), vi.fn(), { edit: vi.fn(), remove });
    s.applySync(sync([event({ sequence: 1 })]));
    const mine = s.removeMessage("e1");
    s.applySync(
      sync([event({ sequence: 2, id: "e1", type: "message.update", text: "", deleted: true })]),
    );
    refuse(new Error("gone"));
    await mine;
    expect(s.getState().items).toHaveLength(0);
  });

  it("clears history when the group changes", () => {
    const s = store();
    s.applySync(sync([event({ sequence: 1 })]));
    s.applySync(sync([], { ...room, groupId: "g2" }));
    expect(s.getState().items).toHaveLength(0);
    expect(s.getState().lastSequence).toBe(0);
  });

  it("tracks typing and expires it", () => {
    vi.useFakeTimers();
    const s = store();
    s.applySync(sync([event({ sequence: 1, type: "typing.update", isTyping: true })]));
    expect(s.getState().typing).toEqual(["Bob"]);
    vi.advanceTimersByTime(7000);
    expect(s.getState().typing).toEqual([]);
    vi.useRealTimers();
  });

  it("keeps an unsent message in the room it was written for", async () => {
    const send = vi.fn().mockRejectedValue(new Error("offline"));
    const s = store(send);
    s.applySync(sync([]));
    s.setDraft("only for this room");
    await s.sendDraft();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ text: "only for this room", groupId: "g1" }),
    );
    s.setOffline(true);
    send.mockClear();
    s.applySync(sync([], { ...room, groupId: "g2" }));
    s.setOffline(false);
    expect(send).not.toHaveBeenCalled();
    expect(s.getState().items).toEqual([]);
  });

  it("keeps the order when the connection drops again during the resend", async () => {
    const s = store(vi.fn().mockRejectedValue(new Error("down")));
    const send = (s as unknown as { deps: { send: ReturnType<typeof vi.fn> } }).deps.send;
    s.applySync(sync([]));
    s.setOffline(true);
    await say(s, "one");
    await say(s, "two");
    send.mockClear();
    let answer: (error: Error) => void = () => undefined;
    let sequence = 10;
    send
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          answer = reject;
        }),
      )
      .mockImplementation(async (request) =>
        event({
          sequence: ++sequence,
          userId: "me",
          text: request.text,
          clientEventId: request.clientEventId,
        }),
      );
    s.setOffline(false);
    s.setOffline(true);
    s.setOffline(false);
    expect(send.mock.calls.map(([request]) => request.text)).toEqual(["one"]);
    answer(new Error("down"));
    await vi.waitFor(() =>
      expect(s.getState().items).toMatchObject([
        {
          messages: [
            { text: "one", status: "sent" },
            { text: "two", status: "sent" },
          ],
        },
      ]),
    );
  });

  it("sends a message again when it only fails after the connection is back", async () => {
    let fail: (error: Error) => void = () => undefined;
    const send = vi
      .fn()
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          fail = reject;
        }),
      )
      .mockResolvedValue(event({ sequence: 2, userId: "me", clientEventId: "c1" }));
    const s = store(send);
    s.applySync(sync([]));
    s.setOffline(true);
    s.setDraft("late");
    const sending = s.sendDraft();
    s.setOffline(false);
    fail(new Error("timeout"));
    await sending;
    await vi.waitFor(() =>
      expect(s.getState().items).toMatchObject([{ messages: [{ status: "sent" }] }]),
    );
  });

  it("sends messages that failed while offline, in order, once the connection is back", async () => {
    const send = vi.fn().mockRejectedValue(new Error("down"));
    const s = store(send);
    s.applySync(sync([]));
    s.setOffline(true);
    await say(s, "one");
    await say(s, "two");
    const statuses = () =>
      s
        .getState()
        .items.flatMap((item) =>
          item.kind === "group"
            ? item.messages.map((message) => message.text + " " + message.status)
            : [],
        );
    expect(statuses()).toEqual(["one failed", "two failed"]);

    let sequence = 10;
    send.mockImplementation(async (request) =>
      event({
        sequence: ++sequence,
        userId: "me",
        text: request.text,
        clientEventId: request.clientEventId,
      }),
    );
    s.setOffline(false);
    await vi.waitFor(() => expect(statuses()).toEqual(["one sent", "two sent"]));
    expect(send).toHaveBeenCalledTimes(4);
  });

  it("keeps the draft when the group changes, but not the reply or another account's draft", () => {
    const s = store();
    s.applySync(sync([]));
    s.setDraft("half written");
    s.setReply({
      key: "k",
      id: "e1",
      userId: "bob",
      userName: "Bob",
      text: "hi",
      createdAt: "",
      replyTo: null,
      mine: false,
      edited: false,
      reactions: [],
      gif: null,
      status: "sent",
    });
    s.applySync(sync([], { ...room, groupId: "g2" }));
    expect(s.getState()).toMatchObject({ draft: "half written", reply: null });
    s.reset();
    expect(s.getState().draft).toBe("");
  });
});
