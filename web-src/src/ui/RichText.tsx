import { Fragment } from "react";
import { api } from "../core/api";
import { splitText } from "../core/text";
import { ticksToClock } from "./format";

// On a touch screen a tap on the message around these opens its buttons.
const only = (event: React.MouseEvent) => event.stopPropagation();

/** A movie time. A click moves the whole room there, like Jellyfin's own seek bar. */
export function TimeButton({
  seconds,
  text = ticksToClock(seconds * 10_000_000),
}: {
  seconds: number;
  text?: string;
}) {
  const go = (event: React.MouseEvent) => {
    only(event);
    void api.seek(seconds).catch(() => undefined);
  };
  return (
    <button
      className="jc-time"
      type="button"
      title="Move everyone here"
      aria-label={`Move everyone to ${text}`}
      onClick={go}
    >
      {text}
    </button>
  );
}

/** Message text with links, names and movie times. Times stay text when they are not in the movie on screen. */
export function RichText({
  text,
  names,
  movieSeconds,
}: {
  text: string;
  names: string[];
  movieSeconds: number;
}) {
  return splitText(text, names).map((part, index) => {
    if (part.kind === "link")
      return (
        <a key={index} href={part.href} target="_blank" rel="noopener noreferrer" onClick={only}>
          {part.text}
        </a>
      );
    if (part.kind === "mention")
      return (
        <span key={index} className="jc-at">
          @{part.name}
        </span>
      );
    if (part.kind === "time" && part.seconds < movieSeconds)
      return <TimeButton key={index} seconds={part.seconds} text={part.text} />;
    return <Fragment key={index}>{part.text}</Fragment>;
  });
}
