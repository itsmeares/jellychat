import { useEffect, useState } from "react";
import { findVideo, isVideoRoute } from "../core/host";

export type PlayerState = { onVideo: boolean; playing: boolean; controls: boolean };

/** Tracks whether a video is on screen, playing, and whether Jellyfin is showing its own player buttons. */
export function usePlayer(): PlayerState {
  const [state, setState] = useState<PlayerState>({
    onVideo: false,
    playing: false,
    controls: false,
  });

  useEffect(() => {
    let bar: Element | null = null;
    const read = () => {
      const video = isVideoRoute() ? findVideo() : null;
      const nextBar = video ? document.querySelector(".videoOsdBottom-maincontrols") : null;
      if (nextBar !== bar) {
        bar = nextBar;
        observer.disconnect();
        if (bar) observer.observe(bar, { attributes: true, attributeFilter: ["class"] });
      }
      const onVideo = !!video;
      const playing = !!video && !video.paused && !video.ended;
      const controls = !!bar && !bar.classList.contains("videoOsdBottom-hidden");
      setState((previous) =>
        previous.onVideo === onVideo &&
        previous.playing === playing &&
        previous.controls === controls
          ? previous
          : { onVideo, playing, controls },
      );
    };
    const observer = new MutationObserver(read);
    read();
    const timer = setInterval(read, 500);
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, []);

  return state;
}

/** Length of the movie on screen in seconds, or 0. */
export function useMovieSeconds(): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const read = () => setSeconds((isVideoRoute() && findVideo()?.duration) || 0);
    read();
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}
