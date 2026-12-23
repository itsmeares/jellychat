// @vitest-environment jsdom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError, api } from "../core/api";
import { PrefsStore } from "../core/prefs";
import { RoomStore } from "../core/room";
import type { RoomInfo } from "../core/types";
import { App } from "../ui/App";
import { ServicesContext } from "../ui/context";

const info: RoomInfo = { inGroup: true, groupId: "g", groupName: "Night", sessionId: "s", participants: ["a", "b"], passwordProtected: false, authorized: true, isOwner: false };
let room: RoomStore;
let root: Root;
const reachedJellyfin = vi.fn();

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(".jc " + selector);
const field = () => find<HTMLInputElement>('[aria-label="Message"]')!;
const click = (selector: string) => flushSync(() => find(selector)!.click());
const press = (target: Element, key: string) => flushSync(() => target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
function type(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  flushSync(() => input.dispatchEvent(new Event("input", { bubbles: true })));
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  room = new RoomStore({ send: vi.fn().mockResolvedValue({}), selfUserId: () => "me" });
  room.applySync({ room: info, roomVersion: "v", events: [] });
  root = createRoot(document.createElement("div"));
  flushSync(() => root.render(createElement(ServicesContext.Provider, { value: { room, prefs: new PrefsStore() } }, createElement(App))));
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
  const emoji = await vi.waitFor(() => find(".jc-pop .grid button") ?? Promise.reject(new Error("no emoji yet")));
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
  [new TypeError("Failed to fetch"), "Could not reach the server"]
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
