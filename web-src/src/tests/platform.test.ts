// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { findVideo, isNativeShell, isVideoRoute } from "../core/host";
import { searchCatalog } from "../core/emoji/search";
import { emojiCatalog } from "../core/emoji/catalog";
import { normalizeServerConfig } from "../core/normalize";

describe("isNativeShell", () => {
  it("is false in a plain browser", () => {
    expect(isNativeShell(window as never)).toBe(false);
  });
  it("detects Jellyfin Desktop and Jellium style hosts", () => {
    expect(isNativeShell({ jmpInfo: { mode: "desktop" } } as never)).toBe(true);
    expect(isNativeShell({ NativeShell: {} } as never)).toBe(true);
  });
});

describe("emoji search", () => {
  it("ranks exact names before loose tags", () => {
    expect(searchCatalog(emojiCatalog, "heart")[0].emoji).toBe("❤️");
    expect(searchCatalog(emojiCatalog, "zzzz")).toEqual([]);
    expect(searchCatalog(emojiCatalog, "")).toBe(emojiCatalog);
  });
});

describe("normalizeServerConfig", () => {
  it("accepts server PascalCase and falls back on bad values", () => {
    expect(
      normalizeServerConfig({
        Theme: "Glass",
        Layout: "floating",
        MessageSide: "sideways",
        AllowUserAppearance: false,
      }),
    ).toMatchObject({
      theme: "jellyfin",
      layout: "floating",
      messageSide: "left",
      allowUserAppearance: false,
    });
    expect(normalizeServerConfig({ Theme: "violet" }).theme).toBe("violet");
    expect(normalizeServerConfig(null).theme).toBe("jellyfin");
  });
});

describe("playback detection", () => {
  it("ignores a preview video on Home", () => {
    window.location.hash = "#/home";
    document.body.innerHTML = "<video></video>";
    expect(findVideo()).toBeNull();
    expect(isVideoRoute()).toBe(false);
  });

  it("finds the player video on the video route", () => {
    window.location.hash = "#/video";
    document.body.innerHTML =
      '<div class="videoPlayerContainer"><video class="htmlvideoplayer"></video></div>';
    expect(findVideo()).not.toBeNull();
    expect(isVideoRoute()).toBe(true);
  });
});
