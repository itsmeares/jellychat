// @vitest-environment jsdom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { usePlayer, type PlayerState } from "../ui/player";

it("follows Jellyfin's own player buttons instead of a timer", async () => {
  window.location.hash = "#/video";
  document.body.innerHTML =
    '<div class="videoPlayerContainer"><video class="htmlvideoplayer"></video></div><div class="videoOsdBottom videoOsdBottom-maincontrols videoOsdBottom-hidden"></div>';
  let state: PlayerState | null = null;
  function Probe() {
    state = usePlayer();
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    flushSync(() => root.render(createElement(Probe)));
    await vi.waitFor(() => expect(state).toMatchObject({ onVideo: true, controls: false }));
    const bar = document.querySelector(".videoOsdBottom")!;
    bar.classList.remove("videoOsdBottom-hidden");
    await vi.waitFor(() => expect(state!.controls).toBe(true), { timeout: 200 });
    bar.classList.add("videoOsdBottom-hidden");
    await vi.waitFor(() => expect(state!.controls).toBe(false), { timeout: 200 });
  } finally {
    flushSync(() => root.unmount());
    document.body.innerHTML = "";
    window.location.hash = "";
  }
});
