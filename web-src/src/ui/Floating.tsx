import { useEffect, useState } from "react";
import type { Side } from "../core/types";
import { nameColor } from "./format";
import { Icon } from "./icons";
import { Panel } from "./Panel";
import { useServices } from "./context";

type Line = { id: string; name: string; text: string };
type Props = {
  open: boolean;
  side: Side;
  controls: boolean;
  onVideo: boolean;
  onOpen: () => void;
  onClose: () => void;
  onActivity: () => void;
};

// Matches the jcline animation, which fades a line out at its end.
const lineMs = 9000;

/** While chat is closed, new messages sit on the movie for a few seconds, like subtitles. */
function Lines({ side, controls, onOpen }: { side: Side; controls: boolean; onOpen: () => void }) {
  const { room } = useServices();
  const [lines, setLines] = useState<Line[]>([]);

  useEffect(
    () =>
      room.onSignal((signal) => {
        if (signal.kind === "deleted")
          setLines((list) => list.filter((item) => item.id !== signal.id));
        if (signal.kind !== "message" || signal.mine) return;
        const line = {
          id: signal.event.id,
          name: signal.event.userName || "Someone",
          text: signal.event.text,
        };
        setLines((list) => [...list.slice(-3), line]);
        setTimeout(() => setLines((list) => list.filter((item) => item !== line)), lineMs);
      }),
    [room],
  );

  return (
    <div className="jc-lines" data-side={side} data-controls={controls ? "1" : "0"}>
      <div role="log" aria-live="polite" aria-label="New messages">
        {lines.map((line) => (
          <button key={line.id} type="button" className="jc-line" onClick={onOpen}>
            <b style={{ color: nameColor(line.name) }}>{line.name}</b>
            {line.text}
          </button>
        ))}
      </div>
      <button type="button" className="jc-say" inert={!controls} onClick={onOpen}>
        <Icon name="chat" />
        Message the room
      </button>
    </div>
  );
}

export function Floating({ open, side, controls, onVideo, onOpen, onClose, onActivity }: Props) {
  if (!open) return <Lines side={side} controls={onVideo && controls} onOpen={onOpen} />;
  return (
    <div
      className="jc-card"
      data-side={side}
      onPointerMove={onActivity}
      onKeyDown={onActivity}
      role="dialog"
      aria-label="JellyChat"
    >
      <Panel onClose={onClose} autoFocus />
    </div>
  );
}
