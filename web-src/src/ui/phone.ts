import { useEffect } from "react";

const phone = "(max-width: 640px) and (orientation: portrait)";

/** On an upright phone the movie moves to the top of the screen and chat takes the space below it, above the keyboard. */
export function usePhoneSplit(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const media = window.matchMedia(phone);
    const root = document.documentElement;
    const update = () => {
      if (media.matches) root.dataset.jcSplit = "1";
      else delete root.dataset.jcSplit;
    };
    update();
    media.addEventListener("change", update);
    return () => {
      media.removeEventListener("change", update);
      delete root.dataset.jcSplit;
    };
  }, [active]);

  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    const update = () => {
      const covered = Math.round(window.innerHeight - view.height - view.offsetTop);
      root.style.setProperty("--jc-kb", (view.scale === 1 && covered > 80 ? covered : 0) + "px");
    };
    view.addEventListener("resize", update);
    view.addEventListener("scroll", update);
    return () => {
      view.removeEventListener("resize", update);
      view.removeEventListener("scroll", update);
      root.style.removeProperty("--jc-kb");
    };
  }, []);
}
