import { useEffect } from "react";

/** "(3) Sintel" in the browser tab. Jellyfin changes the title too, so the number is put back each time. */
export function useTitleCount(unread: number): void {
  useEffect(() => {
    const title = document.querySelector("title");
    if (!unread || !title) return;
    let base = document.title;
    const write = () => {
      document.title = `(${unread}) ${base}`;
    };
    const observer = new MutationObserver(() => {
      if (document.title === `(${unread}) ${base}`) return;
      base = document.title;
      write();
    });
    write();
    observer.observe(title, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      document.title = base;
    };
  }, [unread]);
}

const notes = [660, 880];
const minGapMs = 1000;
let audio: AudioContext | null = null;
let lastAt = 0;

/** Two soft notes. Made here, so there is no sound file to load. */
export function playSound(): void {
  if (Date.now() - lastAt < minGapMs || typeof AudioContext === "undefined") return;
  lastAt = Date.now();
  audio ??= new AudioContext();
  const context = audio;
  const askedAt = lastAt;
  // Browsers keep sound off until the first click on the page.
  void context
    .resume()
    .then(() => {
      if (Date.now() - askedAt > minGapMs) return;
      notes.forEach((frequency, index) => {
        const at = context.currentTime + index * 0.09;
        const note = context.createOscillator();
        const volume = context.createGain();
        note.frequency.value = frequency;
        volume.gain.setValueAtTime(0, at);
        volume.gain.linearRampToValueAtTime(0.1, at + 0.01);
        volume.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
        note.connect(volume).connect(context.destination);
        note.start(at);
        note.stop(at + 0.26);
      });
    })
    .catch(() => undefined);
}
