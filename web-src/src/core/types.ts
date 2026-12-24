export type Theme = "jellyfin" | "violet" | "custom";
export type UserTheme = Theme | "server";
export type Layout = "docked" | "floating";
export type Side = "left" | "right";
export type MessageStyle = "bubbles" | "flat";

export type ServerConfig = {
  theme: Theme;
  layout: Layout;
  messageSide: Side;
  messageStyle: MessageStyle;
  autoHide: boolean;
  shortcutEnabled: boolean;
  allowUserAppearance: boolean;
  customCorners: "sharp" | "soft" | "pill";
  customGlass: boolean;
  /** Empty when the server owner did not turn GIFs on. */
  giphyApiKey: string;
};

export type UserPrefs = {
  theme: UserTheme;
  layout: Layout | null;
  autoHide: boolean | null;
  shortcut: boolean;
  sound: boolean;
  quick: string[];
  favorites: string[];
  recent: string[];
};

export type DevicePrefs = {
  width: number;
  side: Side;
};

export type Resolved = {
  theme: Theme;
  layout: Layout;
  messageSide: Side;
  /** "lines" is the text on the movie in the floating layout. */
  messageStyle: MessageStyle | "lines";
  autoHide: boolean;
  shortcut: boolean;
  locked: boolean;
  customCorners: "sharp" | "soft" | "pill";
  customGlass: boolean;
  width: number;
  side: Side;
};

export type Person = {
  id: string;
  name: string;
  owner: boolean;
  waiting: boolean;
  picture: string;
};

export type RoomInfo = {
  inGroup: boolean;
  groupId: string;
  groupName: string;
  sessionId: string;
  people: Person[];
  passwordProtected: boolean;
  authorized: boolean;
  isOwner: boolean;
};

export type ReplyTarget = {
  eventId: string;
  userId: string;
  userName: string;
  messagePreview: string;
  createdAt: string;
};

export type Gif = { url: string; width: number; height: number };

export type EventReaction = { emoji: string; users: { id: string; name: string }[] };

export type PlaybackAction = "start" | "next" | "play" | "pause" | "seek";

export type RoomEvent = {
  id: string;
  sequence: number;
  type: string;
  userId: string;
  userName: string;
  createdAt: string;
  text: string;
  gif: Gif | null;
  replyTo: ReplyTarget | null;
  emoji: string;
  reactions: EventReaction[];
  edited: boolean;
  deleted: boolean;
  playbackAction: PlaybackAction | "";
  toTicks: number | null;
  positionSeconds: number | null;
  itemName: string;
  clientEventId: string;
  isTyping: boolean | null;
};

export type SyncResponse = {
  room: RoomInfo;
  events: RoomEvent[];
  roomVersion: string;
};

export type ChatMessage = {
  key: string;
  id: string;
  userId: string;
  userName: string;
  text: string;
  /** The text of a GIF message is its title. */
  gif: Gif | null;
  createdAt: string;
  replyTo: ReplyTarget | null;
  mine: boolean;
  edited: boolean;
  reactions: { emoji: string; names: string[]; mine: boolean }[];
  status: "sent" | "sending" | "failed";
};

export type PlaybackNotice = {
  key: string;
  userName: string;
  createdAt: string;
  action: PlaybackAction;
  itemName: string;
  toTicks: number | null;
};

export type TimelineItem =
  | {
      kind: "group";
      key: string;
      userId: string;
      userName: string;
      mine: boolean;
      createdAt: string;
      messages: ChatMessage[];
    }
  | { kind: "playback"; key: string; notice: PlaybackNotice }
  /** The line above the first unread message. */
  | { kind: "new"; key: string };
