// @vitest-environment jsdom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError, api } from "../core/api";
import { normalizeEvent } from "../core/normalize";
import { PrefsStore } from "../core/prefs";
import { RoomStore } from "../core/room";
import type { RoomInfo } from "../core/types";
import { App } from "../ui/App";
import { ServicesContext } from "../ui/context";

const info: RoomInfo = {
  inGroup: true,
  groupId: "g",
  groupName: "Night",
  sessionId: "s",
  people: [
    { id: "me", name: "maya", owner: true, waiting: false, picture: "" },
    { id: "bob", name: "Bob", owner: false, waiting: false, picture: "" },
  ],
  passwordProtected: false,
  authorized: true,
  isOwner: false,
};
let room: RoomStore;
const react = vi.fn();
const edit = vi.fn();
const remove = vi.fn();
let prefs: PrefsStore;
let root: Root;
const reachedJellyfin = vi.fn();

const find = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(".jc " + selector);
const field = () => find<HTMLInputElement>('[aria-label="Message"]')!;
const click = (selector: string) => flushSync(() => find(selector)!.click());
const press = (target: Element, key: string) =>
  flushSync(() =>
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })),
  );
function type(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  flushSync(() => input.dispatchEvent(new Event("input", { bubbles: true })));
}

beforeEach(() => {
  vi.stubGlobal("ApiClient", {
    serverAddress: () => "",
    accessToken: () => "t",
    getCurrentUserId: () => "me",
  });
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  room = new RoomStore({
    send: vi.fn().mockResolvedValue({}),
    react,
    edit,
    remove,
    selfUserId: () => "me",
  });
  room.applySync({ room: info, roomVersion: "v", events: [] });
  prefs = new PrefsStore();
  root = createRoot(document.createElement("div"));
  flushSync(() =>
    root.render(
      createElement(ServicesContext.Provider, { value: { room, prefs } }, createElement(App)),
    ),
  );
  document.addEventListener("keydown", reachedJellyfin);
  press(document.body, "c");
  reachedJellyfin.mockClear();
});

afterEach(() => {
  document.removeEventListener("keydown", reachedJellyfin);
  flushSync(() => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("keeps a half-written message when settings open and when chat closes", () => {
  type(field(), "half written");
  click('[aria-label="Settings"]');
  click('[aria-label="Back to chat"]');
  expect(field().value).toBe("half written");
  click('[aria-label="Close chat"]');
  press(document.body, "c");
  expect(field().value).toBe("half written");
});

it("closes the emoji picker first and chat second on Escape, and tells Jellyfin nothing", () => {
  click('[aria-label="Emoji"]');
  press(find('[aria-label="Search emoji"]')!, "Escape");
  expect(find(".jc-pop")).toBeNull();
  expect(field()).not.toBeNull();
  press(field(), "Escape");
  expect(field()).toBeNull();
  expect(reachedJellyfin).not.toHaveBeenCalled();
});

it("keeps keys away from the player, where digits jump and Space pauses for everyone", () => {
  click('[aria-label="Emoji"]');
  press(find('[aria-label="Search emoji"]')!, "3");
  press(find('[aria-label="Settings"]')!, " ");
  expect(reachedJellyfin).not.toHaveBeenCalled();
  press(find('[aria-label="Settings"]')!, "f");
  expect(reachedJellyfin).toHaveBeenCalledTimes(1);
});

it("puts an emoji where the cursor is", async () => {
  type(field(), "hello world");
  field().setSelectionRange(5, 5);
  click('[aria-label="Emoji"]');
  const emoji = await vi.waitFor(
    () => find(".jc-pop .grid button") ?? Promise.reject(new Error("no emoji yet")),
  );
  flushSync(() => emoji.click());
  expect(field().value).toBe("hello" + emoji.textContent + " world");
  expect(field().selectionStart).toBe(5 + emoji.textContent!.length);
});

it("says when the connection is lost", () => {
  flushSync(() => room.setOffline(true));
  expect(find('[role="status"]')?.textContent).toContain("Reconnecting");
  flushSync(() => room.setOffline(false));
  expect(find('[role="status"]')).toBeNull();
});

it.each([
  [new ApiError(403, ""), "not right"],
  [new ApiError(429, ""), "Too many wrong passwords"],
  [new TypeError("Failed to fetch"), "Could not reach the server"],
])("explains why a room did not unlock: %s", async (failure, expected) => {
  vi.spyOn(api, "unlock").mockRejectedValue(failure);
  flushSync(() => room.setRoom({ ...info, passwordProtected: true, authorized: false }));
  click(".jc-btn.pri");
  await vi.waitFor(() => expect(find(".jc-err")?.textContent).toContain(expected));
});

it("closes only the emoji picker on Escape in settings", () => {
  click('[aria-label="Settings"]');
  click('[aria-label="Quick emoji 1"]');
  press(find('[aria-label="Search emoji"]')!, "Escape");
  expect(find(".jc-pop")).toBeNull();
  expect(find(".jc-set")).not.toBeNull();
  expect(reachedJellyfin).not.toHaveBeenCalled();
});

function hear(text: string, sequence: number) {
  const event = {
    id: "e" + sequence,
    sequence,
    type: "chat.message",
    userId: "bob",
    userName: "Bob",
    createdAt: new Date().toISOString(),
    text,
    gif: null,
    replyTo: null,
    emoji: "",
    reactions: [],
    edited: false,
    deleted: false,
    playbackAction: "" as const,
    toTicks: null,
    positionSeconds: null,
    itemName: "",
    clientEventId: "",
    isTyping: null,
  };
  flushSync(() => room.applySync({ room: info, roomVersion: "v", events: [event] }));
}

it("shows a message's buttons after a tap", () => {
  hear("hello", 1);
  const message = find(".jc-m")!;
  flushSync(() => message.querySelector("p")!.click());
  expect(message.classList.contains("tapped")).toBe(true);
  flushSync(() => message.querySelector("p")!.click());
  expect(message.classList.contains("tapped")).toBe(false);
});

it("puts new messages on the movie in the floating layout, and opens chat from there", () => {
  flushSync(() => prefs.updateUser({ layout: "floating" }));
  flushSync(() => field() && press(field(), "Escape"));
  hear("look behind her", 1);
  expect(find(".jc-line")?.textContent).toBe("Boblook behind her");
  click(".jc-line");
  expect(find(".jc-card .jc-who")?.textContent).toBe("Bob");
  expect(find(".jc-line")).toBeNull();
});

it("takes the message of the last room off the screen in a new room", async () => {
  press(field(), "Escape");
  const event = normalizeEvent({
    Id: "e1",
    Sequence: 1,
    Type: "chat.message",
    UserId: "bob",
    UserName: "Bob",
    CreatedAtUtc: new Date().toISOString(),
    Text: "hi there",
  });
  flushSync(() => room.applySync({ room: info, roomVersion: "v", events: [event] }));
  expect(find(".jc-toast")?.textContent).toContain("hi there");
  flushSync(() =>
    room.applySync({ room: { ...info, groupId: "g2" }, roomVersion: "w", events: [] }),
  );
  await vi.waitFor(() => expect(find(".jc-toast")).toBeNull());
});

it("goes back to the message field after Send", () => {
  vi.spyOn(room, "sendDraft").mockResolvedValue();
  type(field(), "hello");
  const send = find('[aria-label="Send"]')!;
  send.focus();
  flushSync(() => send.click());
  expect(document.activeElement).toBe(field());
});

it("opens the emoji picker for one message and puts the emoji there", () => {
  flushSync(() => prefs.updateUser({ layout: "docked" }));
  if (!find(".jc-head")) click(".jc-hbtn");
  hear("nice shot", 1);
  react.mockResolvedValue({
    id: "e1",
    sequence: 2,
    text: "nice shot",
    reactions: [{ emoji: "👍", users: [{ id: "me", name: "maya" }] }],
  });
  click('.jc-tb [aria-label="React"]');
  expect(find(".jc-chip")?.textContent).toContain("Reacting to Bob: nice shot");
  click('.jc-pop [aria-label="React 👍"]');
  expect(react).toHaveBeenCalledWith("e1", "👍", true);
  expect(find(".jc-pop")).toBeNull();
  expect(find(".jc-rs button")?.getAttribute("aria-pressed")).toBe("true");
});

function people(change: Partial<RoomInfo["people"][number]>) {
  flushSync(() =>
    room.applySync({
      room: { ...info, people: [info.people[0], { ...info.people[1], ...change }] },
      roomVersion: "v",
      events: [],
    }),
  );
}

it("says who the room waits for, but not during a normal short pause", () => {
  vi.useFakeTimers();
  people({ waiting: true });
  flushSync(() => vi.advanceTimersByTime(1000));
  expect(find(".jc-head .t")?.textContent).toBe("Night2 watching");
  flushSync(() => vi.advanceTimersByTime(1000));
  expect(find(".jc-head .t")?.textContent).toBe("NightWaiting for Bob");
  people({ waiting: false });
  expect(find(".jc-head .t")?.textContent).toBe("Night2 watching");
  vi.useRealTimers();
});

it("lists who is here, with their picture and the room owner", () => {
  people({ picture: "77" });
  click(".jc-head .t");
  const rows = [...document.querySelectorAll(".jc-people li")];
  expect(rows.map((row) => row.textContent)).toEqual(["Mmaya (you)Room owner", "Bob"]);
  expect(rows[1].querySelector("img")?.getAttribute("src")).toBe("/UserImage?userId=bob&tag=77");
  click('[aria-label="Back to chat"]');
  expect(field()).not.toBeNull();
});

it("asks once before deleting, and only offers it for my messages or to the room owner", () => {
  hear("not mine", 1);
  expect(find('.jc-tb [aria-label="Delete"]')).toBeNull();
  flushSync(() =>
    room.applySync({ room: { ...info, isOwner: true }, roomVersion: "v", events: [] }),
  );
  expect(find('.jc-tb [aria-label="Edit"]')).toBeNull();
  click('.jc-tb [aria-label="Delete"]');
  expect(remove).not.toHaveBeenCalled();
  click(".jc-tb .sure");
  expect(remove).toHaveBeenCalledWith("e1");
  expect(find(".jc-m")).toBeNull();
});

it("completes a name after @, and Escape closes only the list", () => {
  type(field(), "hi @b");
  expect(find(".jc-names")?.textContent).toBe("BBob");
  press(field(), "Escape");
  expect(find(".jc-names")).toBeNull();
  type(field(), "hi @bo");
  press(field(), "Enter");
  expect(field().value).toBe("hi @Bob ");
  expect(find(".jc-names")).toBeNull();
});

it("marks a message that calls me, and opens links in a new tab without saying where they came from", () => {
  hear("@maya see https://a.b/c", 1);
  expect(find(".jc-m.me .jc-at")?.textContent).toBe("@maya");
  expect(find(".jc-m a")?.outerHTML).toBe(
    '<a href="https://a.b/c" target="_blank" rel="noopener noreferrer">https://a.b/c</a>',
  );
});

it("makes a movie time a button that moves the room, but only for a time inside the movie", () => {
  vi.useFakeTimers();
  const seek = vi.spyOn(api, "seek").mockResolvedValue();
  const video = document.body.appendChild(document.createElement("video"));
  video.className = "htmlvideoplayer";
  Object.defineProperty(video, "duration", { value: 300 });
  window.location.hash = "#/video";
  press(field(), "Escape");
  press(document.body, "c");
  hear("the bit at 1:05, not 9:00", 1);
  expect([...document.querySelectorAll(".jc-m .jc-time")].map((item) => item.textContent)).toEqual([
    "1:05",
  ]);
  click(".jc-m .jc-time");
  expect(seek).toHaveBeenCalledWith(65);
  window.location.hash = "";
  vi.useRealTimers();
});

it("shows the number of missed messages in the tab title, also when Jellyfin changes it", async () => {
  document.title = "(500) Days of Summer";
  hear("seen", 1);
  expect(document.title).toBe("(500) Days of Summer");
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  flushSync(() => document.dispatchEvent(new Event("visibilitychange")));
  hear("one", 2);
  hear("two", 3);
  expect(document.title).toBe("(2) (500) Days of Summer");
  document.title = "Sintel";
  await vi.waitFor(() => expect(document.title).toBe("(2) Sintel"));
  hidden.mockReturnValue(false);
  flushSync(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(document.title).toBe("Sintel");
  expect(find(".jc-new")?.nextElementSibling?.textContent).toContain("one");
});

it("plays a sound only after someone turned it on", () => {
  const start = vi.fn();
  const node = () => ({
    frequency: {},
    gain: {
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
    },
    connect: (next: unknown) => next,
    start,
    stop() {},
  });
  const audio = vi.fn(function () {
    return {
      currentTime: 0,
      resume: () => ({
        // oxlint-disable-next-line unicorn/no-thenable -- plays the notes at once, so the test does not have to wait
        then: (run: () => void) => {
          run();
          return Promise.resolve();
        },
      }),
      createOscillator: node,
      createGain: node,
    };
  });
  vi.stubGlobal("AudioContext", audio);
  hear("quiet", 1);
  expect(start).not.toHaveBeenCalled();
  flushSync(() => prefs.updateUser({ sound: true }));
  hear("loud", 2);
  hear("too soon for a second one", 3);
  expect(start).toHaveBeenCalledTimes(2);
});

it("offers GIFs only when the server has a key, and sends the one that was clicked", async () => {
  expect(find('[aria-label="GIF"]')).toBeNull();
  vi.spyOn(api, "config").mockResolvedValue({ ...prefs.getState().server, giphyApiKey: "k" });
  const found = {
    data: [
      {
        id: "a",
        title: "Wow GIF",
        images: {
          fixed_width: {
            url: "https://media1.giphy.com/a.gif",
            webp: "https://media1.giphy.com/a.webp?cid=1",
            width: "200",
            height: "100",
          },
        },
      },
    ],
    meta: { status: 200, response_id: "r" },
  };
  const fetched = vi.fn(
    async (url: string) => new Response(JSON.stringify(url.includes("giphy") ? found : {})),
  );
  vi.stubGlobal("fetch", fetched);
  await prefs.load();
  flushSync(() => undefined);
  const sendGif = vi.spyOn(room, "sendGif").mockResolvedValue();
  click('[aria-label="GIF"]');
  const gif = await vi.waitFor(
    () => find('.jc-gifs [aria-label="Wow GIF"]') ?? Promise.reject(new Error("no GIF yet")),
  );
  expect(fetched.mock.calls.map(([url]) => url).filter((url) => url.includes("giphy"))).toEqual([
    "https://api.giphy.com/v1/gifs/trending?api_key=k&limit=24&rating=pg-13",
  ]);
  flushSync(() => gif.click());
  expect(sendGif).toHaveBeenCalledWith({
    id: "a",
    title: "Wow GIF",
    url: "https://media1.giphy.com/a.webp?cid=1",
    width: 200,
    height: 100,
  });
  expect(find(".jc-gifs")).toBeNull();
});

it("says when the GIF searches of this hour are used up", async () => {
  vi.spyOn(api, "config").mockResolvedValue({ ...prefs.getState().server, giphyApiKey: "k" });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => new Response("{}", { status: url.includes("giphy") ? 429 : 200 })),
  );
  await prefs.load();
  flushSync(() => undefined);
  click('[aria-label="GIF"]');
  await vi.waitFor(() =>
    expect(find(".jc-pop .none")?.textContent).toContain("used up its GIF searches"),
  );
});

it("takes a deleted message off the movie", () => {
  flushSync(() => prefs.updateUser({ layout: "floating" }));
  flushSync(() => field() && press(field(), "Escape"));
  hear("spoiler", 1);
  expect(find(".jc-line")).not.toBeNull();
  const gone = {
    ...room["events"][0],
    sequence: 2,
    type: "message.update",
    text: "",
    deleted: true,
  };
  flushSync(() => room.applySync({ room: info, roomVersion: "v", events: [gone] }));
  expect(find(".jc-line")).toBeNull();
});
