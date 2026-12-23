import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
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
  const { draft, reply, reacting, editing } = useStore(room);
  const user = useStore(prefs).user;
  const [picker, setPicker] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocus || !input.current) return;
    input.current.focus();
    input.current.setSelectionRange(input.current.value.length, input.current.value.length);
  }, [autoFocus]);

  useEffect(() => {
    if (reply || editing) input.current?.focus();
  }, [reply, editing?.message.id]);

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
    const field = input.current;
    if (!field) return;
    const start = field.selectionStart ?? draft.length;
    const end = field.selectionEnd ?? start;
    if (draft.length - (end - start) + emoji.length > maxLength) return;
    flushSync(() => room.setDraft(draft.slice(0, start) + emoji + draft.slice(end)));
    field.focus();
    field.setSelectionRange(start + emoji.length, start + emoji.length);
  };

  const react = (emoji: string) => void room.sendReaction(emoji);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "Escape" || event.nativeEvent.isComposing || !(picker || reacting || reply || editing)) return;
    event.stopPropagation();
    if (reacting) room.setReacting(null);
    else if (picker) setPicker(false);
    else if (editing) room.setEditing(null);
    else room.setReply(null);
    input.current?.focus();
  };

  const toggleFavorite = (emoji: string) => {
    const has = user.favorites.includes(emoji);
    prefs.updateUser({ favorites: has ? user.favorites.filter((item) => item !== emoji) : [emoji, ...user.favorites].slice(0, 40) });
  };

  return (
    <div className="jc-comp" onKeyDown={onKeyDown}>
      {reply && (
        <div className="jc-chip">
          <span>Replying to <b>{reply.userName}</b>: {reply.text}</span>
          <button className="jc-ib" type="button" aria-label="Cancel reply" onClick={() => room.setReply(null)}><Icon name="x" /></button>
        </div>
      )}
      {reacting && (
        <div className="jc-chip">
          <span>Reacting to <b>{reacting.userName}</b>: {reacting.text}</span>
          <button className="jc-ib" type="button" aria-label="Cancel reaction" onClick={() => room.setReacting(null)}><Icon name="x" /></button>
        </div>
      )}
      {editing && (
        <div className="jc-chip">
          <span role="status">{editing.status === "failed" ? "Could not save. Try again." : <>Editing: {editing.message.text}</>}</span>
          <button className="jc-ib" type="button" aria-label="Cancel edit" onClick={() => room.setEditing(null)}><Icon name="x" /></button>
        </div>
      )}
      {(picker || reacting) && (
        <div className="jc-pop">
          <div className="row" role="group" aria-label="Send as reaction">
            {user.quick.map((emoji) => (
              <button key={emoji} type="button" onClick={() => (reacting ? insert(emoji) : react(emoji))} aria-label={"React " + emoji}>{emoji}</button>
            ))}
          </div>
          <EmojiPicker recent={user.recent} favorites={user.favorites} onPick={insert} onToggleFavorite={toggleFavorite} autoFocus />
        </div>
      )}
      <div className="jc-bar">
        <div className="jc-inp">
          <button className="jc-ib" type="button" aria-label="Emoji" aria-pressed={picker || !!reacting} onClick={() => { setPicker(!picker && !reacting); room.setReacting(null); }}><Icon name="smile" /></button>
          <input
            ref={input}
            value={draft}
            maxLength={maxLength}
            placeholder="Message the room"
            aria-label="Message"
            enterKeyHint="send"
            onChange={(event) => { room.setDraft(event.target.value); if (event.target.value) room.notifyTyping(); }}
            onBlur={() => room.stopTyping()}
            onKeyDown={(event) => {
              if (event.key === "ArrowUp" && !draft) { event.preventDefault(); room.editLast(); }
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); }
            }}
          />
          {!draft && (
            <div className="jc-qi" role="group" aria-label="Quick reactions">
              {user.quick.slice(0, 3).map((emoji) => (
                <button key={emoji} type="button" onClick={() => { react(emoji); prefs.recordRecent(emoji); }} aria-label={"React " + emoji}>{emoji}</button>
              ))}
            </div>
          )}
        </div>
        <button className="jc-go" type="button" hidden={!draft.trim()} aria-label={editing ? "Save" : "Send"} aria-disabled={!draft.trim()} onClick={submit}><Icon name={editing ? "check" : "send"} /></button>
      </div>
    </div>
  );
}
