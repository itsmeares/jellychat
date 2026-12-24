import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { currentUserId } from "../core/api";
import { mentionAt } from "../core/text";
import { Avatar } from "./Avatar";
import { GifPicker } from "./GifPicker";
import { EmojiPicker } from "./EmojiPicker";
import { Icon } from "./icons";
import { useServices } from "./context";
import { useStore } from "./hooks";

type Props = {
  autoFocus?: boolean;
};

const maxLength = 500;

export function Composer({ autoFocus }: Props) {
  const { room, prefs } = useServices();
  const { draft, reply, reacting, editing, room: info } = useStore(room);
  const {
    user,
    server: { giphyApiKey },
  } = useStore(prefs);
  const [picker, setPicker] = useState(false);
  const [gifs, setGifs] = useState(false);
  const [caret, setCaret] = useState(0);
  const [chosen, setChosen] = useState(0);
  /** The text for which Escape closed the list of names. */
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocus || !input.current) return;
    input.current.focus();
    input.current.setSelectionRange(input.current.value.length, input.current.value.length);
  }, [autoFocus]);

  const editingId = editing?.message.id;
  useEffect(() => {
    if (reply || editingId) input.current?.focus();
  }, [reply, editingId]);

  const others = (info?.people || []).filter((person) => person.id !== currentUserId());
  const mention =
    closedFor === draft
      ? null
      : mentionAt(
          draft,
          caret,
          others.map((person) => person.name),
        );
  const matches = mention
    ? others.filter((person) => mention.names.includes(person.name)).slice(0, 6)
    : [];
  const active = Math.min(chosen, matches.length - 1);

  const replace = (start: number, end: number, text: string) => {
    const field = input.current;
    if (!field || draft.length - (end - start) + text.length > maxLength) return;
    const at = start + text.length;
    flushSync(() => {
      room.setDraft(draft.slice(0, start) + text + draft.slice(end));
      setCaret(at);
    });
    field.focus();
    field.setSelectionRange(at, at);
  };

  const pickName = (name: string) => {
    if (mention) replace(mention.start, caret, `@${name} `);
    setChosen(0);
  };

  const submit = () => {
    if (!draft.trim()) return;
    void room.sendDraft();
    setPicker(false);
    // The Send button disappears, and on a phone the keyboard would close with it.
    input.current?.focus();
  };

  const insert = (emoji: string) => {
    prefs.recordRecent(emoji);
    if (reacting) {
      void room.toggleReaction(reacting.id, emoji);
      room.setReacting(null);
      return;
    }
    const start = input.current?.selectionStart ?? draft.length;
    replace(start, input.current?.selectionEnd ?? start, emoji);
  };

  const react = (emoji: string) => void room.sendReaction(emoji);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (
      event.key !== "Escape" ||
      event.nativeEvent.isComposing ||
      !(matches.length || gifs || picker || reacting || reply || editing)
    )
      return;
    event.stopPropagation();
    if (matches.length) setClosedFor(draft);
    else if (reacting) room.setReacting(null);
    else if (gifs) setGifs(false);
    else if (picker) setPicker(false);
    else if (editing) room.setEditing(null);
    else room.setReply(null);
    input.current?.focus();
  };

  const toggleFavorite = (emoji: string) => {
    const has = user.favorites.includes(emoji);
    prefs.updateUser({
      favorites: has
        ? user.favorites.filter((item) => item !== emoji)
        : [emoji, ...user.favorites].slice(0, 40),
    });
  };

  return (
    <div className="jc-comp" onKeyDown={onKeyDown}>
      {reply && (
        <div className="jc-chip">
          <span>
            Replying to <b>{reply.userName}</b>: {reply.text}
          </span>
          <button
            className="jc-ib"
            type="button"
            aria-label="Cancel reply"
            onClick={() => room.setReply(null)}
          >
            <Icon name="x" />
          </button>
        </div>
      )}
      {reacting && (
        <div className="jc-chip">
          <span>
            Reacting to <b>{reacting.userName}</b>: {reacting.text}
          </span>
          <button
            className="jc-ib"
            type="button"
            aria-label="Cancel reaction"
            onClick={() => room.setReacting(null)}
          >
            <Icon name="x" />
          </button>
        </div>
      )}
      {editing && (
        <div className="jc-chip">
          <span role="status">
            {editing.status === "failed" ? (
              "Could not save. Try again."
            ) : (
              <>Editing: {editing.message.text}</>
            )}
          </span>
          <button
            className="jc-ib"
            type="button"
            aria-label="Cancel edit"
            onClick={() => room.setEditing(null)}
          >
            <Icon name="x" />
          </button>
        </div>
      )}
      {matches.length > 0 && !picker && !gifs && !reacting && (
        <div className="jc-pop jc-names" id="jc-names" role="listbox" aria-label="People">
          {matches.map((person, index) => (
            <button
              key={person.id}
              id={"jc-name-" + index}
              type="button"
              role="option"
              aria-selected={index === active}
              tabIndex={-1}
              onPointerDown={(event) => event.preventDefault()}
              onPointerMove={() => setChosen(index)}
              onClick={() => pickName(person.name)}
            >
              <Avatar id={person.id} name={person.name} small />
              {person.name}
            </button>
          ))}
        </div>
      )}
      {gifs && !reacting && (
        <div className="jc-pop">
          <GifPicker
            apiKey={giphyApiKey}
            onPick={(gif) => {
              void room.sendGif(gif);
              setGifs(false);
              input.current?.focus();
            }}
          />
        </div>
      )}
      {(picker || reacting) && (
        <div className="jc-pop">
          <div className="row" role="group" aria-label="Send as reaction">
            {user.quick.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => (reacting ? insert(emoji) : react(emoji))}
                aria-label={"React " + emoji}
              >
                {emoji}
              </button>
            ))}
          </div>
          <EmojiPicker
            recent={user.recent}
            favorites={user.favorites}
            onPick={insert}
            onToggleFavorite={toggleFavorite}
            autoFocus
          />
        </div>
      )}
      <div className="jc-bar">
        <div className="jc-inp">
          <button
            className="jc-ib"
            type="button"
            aria-label="Emoji"
            aria-pressed={picker || !!reacting}
            onClick={() => {
              setPicker(!picker && !reacting);
              setGifs(false);
              room.setReacting(null);
            }}
          >
            <Icon name="smile" />
          </button>
          {giphyApiKey && !editing && (
            <button
              className="jc-ib"
              type="button"
              aria-label="GIF"
              aria-pressed={gifs && !reacting}
              onClick={() => {
                setGifs(!gifs || !!reacting);
                setPicker(false);
                room.setReacting(null);
              }}
            >
              <Icon name="gif" />
            </button>
          )}
          <input
            ref={input}
            value={draft}
            maxLength={maxLength}
            placeholder="Message the room"
            aria-label="Message"
            enterKeyHint="send"
            role="combobox"
            aria-expanded={matches.length > 0}
            aria-controls="jc-names"
            aria-autocomplete="list"
            aria-activedescendant={matches.length ? "jc-name-" + active : undefined}
            onSelect={(event) => setCaret(event.currentTarget.selectionStart ?? 0)}
            onChange={(event) => {
              setCaret(event.target.selectionStart ?? 0);
              setChosen(0);
              room.setDraft(event.target.value);
              if (event.target.value) room.notifyTyping();
            }}
            onBlur={() => room.stopTyping()}
            onKeyDown={(event) => {
              if (matches.length && !event.nativeEvent.isComposing) {
                const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
                if (step) {
                  event.preventDefault();
                  setChosen((active + step + matches.length) % matches.length);
                  return;
                }
                if (event.key === "Enter" || event.key === "Tab") {
                  event.preventDefault();
                  pickName(matches[active].name);
                  return;
                }
              }
              if (event.key === "ArrowUp" && !draft) {
                event.preventDefault();
                room.editLast();
              }
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
          />
          {!draft && (
            <div className="jc-qi" role="group" aria-label="Quick reactions">
              {user.quick.slice(0, 3).map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    react(emoji);
                    prefs.recordRecent(emoji);
                  }}
                  aria-label={"React " + emoji}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          className="jc-go"
          type="button"
          hidden={!draft.trim()}
          aria-label={editing ? "Save" : "Send"}
          aria-disabled={!draft.trim()}
          onClick={submit}
        >
          <Icon name={editing ? "check" : "send"} />
        </button>
      </div>
    </div>
  );
}
