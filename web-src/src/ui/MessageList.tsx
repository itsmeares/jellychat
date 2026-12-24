import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { currentUserId } from "../core/api";
import { splitText } from "../core/text";
import type { ChatMessage, Person, TimelineItem } from "../core/types";
import { Avatar } from "./Avatar";
import { clock, nameColor } from "./format";
import { Icon } from "./icons";
import { useServices } from "./context";
import { useStore } from "./hooks";
import { useMovieSeconds } from "./player";
import { RichText, TimeButton } from "./RichText";

type Props = {
  items: TimelineItem[];
  people: Person[];
  typing: string[];
  offline: boolean;
  onReply: (message: ChatMessage) => void;
  onReact: (message: ChatMessage) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onEdit: (message: ChatMessage) => void;
  onDelete: (messageId: string) => void;
  isOwner: boolean;
  onRetry: (key: string) => void;
};

const maxGifHeight = 240;

const playbackIcon = {
  start: "play",
  next: "play",
  play: "play",
  pause: "pause",
  seek: "seek",
} as const;

/** The text of a playback row. Pause, jump and play end with the movie time. */
function playbackText(item: Extract<TimelineItem, { kind: "playback" }>): string {
  const { notice } = item;
  const name = notice.userName;
  if (notice.action === "pause") return `${name} paused at `;
  if (notice.action === "seek") return `${name} jumped to `;
  if (notice.action === "start") return `${name} started ${notice.itemName || "playback"}`;
  if (notice.action === "next") return `Now playing ${notice.itemName || "the next item"}`;
  return `${name} resumed at `;
}

function copyText(text: string): void {
  const done = navigator.clipboard?.writeText(text);
  if (done) {
    done.catch(() => legacyCopy(text));
  } else {
    legacyCopy(text);
  }
}

function legacyCopy(text: string): void {
  const area = document.createElement("textarea");
  area.value = text;
  area.style.cssText = "position:fixed;opacity:0";
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand("copy");
  } catch {
    /* nothing more to try */
  }
  area.remove();
}

function typingLabel(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} is typing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
  return "Several people are typing";
}

// The draft shares a store with the messages, so memo keeps typing from drawing the whole list again.
export const MessageList = memo(function MessageList({
  items,
  people,
  typing,
  offline,
  onReply,
  onReact,
  onToggleReaction,
  onEdit,
  onDelete,
  isOwner,
  onRetry,
}: Props) {
  const { prefs } = useServices();
  const {
    user,
    resolved: { messageSide, messageStyle },
  } = useStore(prefs);
  const quick = user.quick.slice(0, 3);
  const bubbles = messageStyle === "bubbles";
  const lines = messageStyle === "lines";
  const mineRight = messageSide === "right" && bubbles;
  const movieSeconds = useMovieSeconds();
  const self = currentUserId();
  const myName = people.find((person) => person.id === self)?.name || "";
  // People who left can still be mentioned in older messages.
  const names = useMemo(
    () => [
      ...new Set([
        ...people.map((person) => person.name),
        ...items.flatMap((item) => (item.kind === "group" ? item.userName : [])),
      ]),
    ],
    [people, items],
  );
  const callsMe = (message: ChatMessage) =>
    !message.mine &&
    !message.gif &&
    !!myName &&
    splitText(message.text, names).some((part) => part.kind === "mention" && part.name === myName);
  const [tapped, setTapped] = useState("");
  const [deleting, setDeleting] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [unseen, setUnseen] = useState(0);
  const [highlight, setHighlight] = useState("");
  const lastCount = useRef(0);

  const messageCount = items.reduce(
    (total, item) =>
      total + (item.kind === "group" ? item.messages.length : item.kind === "new" ? 0 : 1),
    0,
  );

  useLayoutEffect(() => {
    const log = logRef.current;
    if (!log) return;
    const added = messageCount - lastCount.current;
    lastCount.current = messageCount;
    if (stick.current) {
      log.scrollTop = log.scrollHeight;
      setUnseen(0);
    } else if (added > 0) {
      setUnseen((count) => count + added);
    }
  }, [messageCount, items]);

  // The space for messages also changes on its own: a phone keyboard, a reply, the connection strip.
  useEffect(() => {
    const log = logRef.current;
    if (!log || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (stick.current) log.scrollTop = log.scrollHeight;
    });
    observer.observe(log);
    return () => observer.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    const log = logRef.current;
    if (!log) return;
    stick.current = log.scrollHeight - log.scrollTop - log.clientHeight < 48;
    if (stick.current) setUnseen(0);
  }, []);

  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => setHighlight(""), 1600);
    return () => clearTimeout(timer);
  }, [highlight]);

  useEffect(() => {
    if (!deleting) return;
    const timer = setTimeout(() => setDeleting(""), 4000);
    return () => clearTimeout(timer);
  }, [deleting]);

  const jumpTo = (eventId: string) => {
    const target = logRef.current?.querySelector<HTMLElement>(
      `[data-event-id="${CSS.escape(eventId)}"]`,
    );
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    setHighlight(eventId);
  };

  const scrollDown = () => {
    const log = logRef.current;
    if (log) log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
  };

  return (
    <div className="jc-body">
      <div
        className="jc-log"
        ref={logRef}
        onScroll={onScroll}
        role="log"
        aria-live="polite"
        aria-label="Chat messages"
      >
        {items.length === 0 && <div className="jc-empty">No messages yet. Say hi to the room.</div>}
        {items.map((item) =>
          item.kind === "new" ? (
            <div className="jc-new" role="separator" key={item.key}>
              New messages
            </div>
          ) : item.kind === "playback" ? (
            <div className="jc-sys" key={item.key}>
              <Icon name={playbackIcon[item.notice.action]} />
              <span>
                {playbackText(item)}
                {item.notice.action !== "start" &&
                  item.notice.action !== "next" &&
                  item.notice.toTicks !== null && (
                    <TimeButton seconds={Math.floor(item.notice.toTicks / 10_000_000)} />
                  )}
              </span>
            </div>
          ) : (
            <div
              className={"jc-g" + (item.mine ? " mine" : "") + (item.mine && mineRight ? " r" : "")}
              key={item.key}
              data-mine={item.mine ? "1" : "0"}
            >
              {!lines && <Avatar id={item.userId} name={item.userName} small />}
              <div className="jc-gb">
                <div className="jc-gh">
                  <b style={bubbles ? undefined : { color: nameColor(item.userName) }}>
                    {item.mine ? "You" : item.userName}
                  </b>
                  <time>{clock(item.createdAt)}</time>
                </div>
                {item.messages.map((message, index) => (
                  <div
                    key={message.key}
                    className={
                      "jc-m" +
                      (index === 0 ? " first" : "") +
                      (index === item.messages.length - 1 ? " last" : "") +
                      (highlight && highlight === message.id ? " hl" : "") +
                      (tapped === message.key ? " tapped" : "") +
                      (callsMe(message) ? " me" : "")
                    }
                    data-event-id={message.id}
                    data-status={message.status}
                  >
                    {message.replyTo && (
                      <button
                        className="jc-quote"
                        type="button"
                        onClick={() => jumpTo(message.replyTo!.eventId)}
                      >
                        <b>{message.replyTo.userName}</b>
                        {message.replyTo.messagePreview}
                      </button>
                    )}
                    {/* Touch screens have no hover, so a tap shows the buttons. */}
                    <p
                      className={message.gif ? "gif" : undefined}
                      onClick={() => setTapped(tapped === message.key ? "" : message.key)}
                    >
                      {lines && index === 0 && (
                        <b className="jc-who" style={{ color: nameColor(item.userName) }}>
                          {item.mine ? "You" : item.userName}
                        </b>
                      )}
                      {message.gif ? (
                        <img
                          className="jc-gif"
                          src={message.gif.url}
                          alt={message.text}
                          style={{
                            width: Math.min(
                              message.gif.width,
                              (maxGifHeight * message.gif.width) / message.gif.height,
                            ),
                            aspectRatio: `${message.gif.width} / ${message.gif.height}`,
                          }}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <RichText text={message.text} names={names} movieSeconds={movieSeconds} />
                      )}
                      {message.edited && <small> (edited)</small>}
                    </p>
                    {message.reactions.length > 0 && (
                      <div className="jc-rs">
                        {message.reactions.map((reaction) => (
                          <button
                            key={reaction.emoji}
                            type="button"
                            aria-pressed={reaction.mine}
                            title={reaction.names.join(", ")}
                            aria-label={`${reaction.emoji} from ${reaction.names.join(", ")}`}
                            onClick={() => onToggleReaction(message.id, reaction.emoji)}
                          >
                            {reaction.emoji}
                            <span>{reaction.names.length}</span>
                          </button>
                        ))}
                        {tapped === message.key && (
                          <small>
                            {message.reactions
                              .map((reaction) => reaction.emoji + " " + reaction.names.join(", "))
                              .join("  ")}
                          </small>
                        )}
                      </div>
                    )}
                    {message.status === "failed" && (
                      <button
                        className="jc-fail"
                        type="button"
                        onClick={() => onRetry(message.key)}
                      >
                        {offline ? "Waiting for the connection" : "Not sent. Tap to retry"}
                      </button>
                    )}
                    {message.status === "sent" && (
                      <div className="jc-tb">
                        {quick.map((emoji) => (
                          <button
                            key={emoji}
                            className="q"
                            type="button"
                            aria-label={"React " + emoji}
                            onClick={() => {
                              onToggleReaction(message.id, emoji);
                              setTapped("");
                            }}
                          >
                            {emoji}
                          </button>
                        ))}
                        <button
                          type="button"
                          aria-label="React"
                          title="React"
                          onClick={() => {
                            onReact(message);
                            setTapped("");
                          }}
                        >
                          <Icon name="smile" />
                        </button>
                        <button
                          type="button"
                          aria-label="Reply"
                          title="Reply"
                          onClick={() => onReply(message)}
                        >
                          <Icon name="reply" />
                        </button>
                        {!message.gif && (
                          <button
                            type="button"
                            aria-label="Copy"
                            title="Copy"
                            onClick={() => copyText(message.text)}
                          >
                            <Icon name="copy" />
                          </button>
                        )}
                        {message.mine && !message.gif && (
                          <button
                            type="button"
                            aria-label="Edit"
                            title="Edit"
                            onClick={() => {
                              onEdit(message);
                              setTapped("");
                            }}
                          >
                            <Icon name="edit" />
                          </button>
                        )}
                        {(message.mine || isOwner) &&
                          (deleting === message.id ? (
                            <button
                              className="sure"
                              type="button"
                              onClick={() => onDelete(message.id)}
                            >
                              Delete?
                            </button>
                          ) : (
                            <button
                              type="button"
                              aria-label="Delete"
                              title="Delete"
                              onClick={() => setDeleting(message.id)}
                            >
                              <Icon name="trash" />
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ),
        )}
      </div>
      {unseen > 0 && (
        <button className="jc-jump" type="button" onClick={scrollDown}>
          <Icon name="down" />
          {unseen} new
        </button>
      )}
      <div className={"jc-typing" + (typing.length ? " on" : "")} aria-live="polite">
        {typing.length > 0 && (
          <>
            <span className="jc-dots">
              <i />
              <i />
              <i />
            </span>
            {typingLabel(typing)}
          </>
        )}
      </div>
    </div>
  );
});
