import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isEditable, portalTarget, syncPlayButton } from "../core/host";
import { Avatar } from "./Avatar";
import { Dock } from "./Dock";
import { Floating } from "./Floating";
import { ReactionOverlay } from "./ReactionOverlay";
import { useWaiting } from "./People";
import { EdgeTab, HeaderButton, useHeaderSlot } from "./Triggers";
import { useServices } from "./context";
import { useStore } from "./hooks";
import { usePhoneSplit } from "./phone";
import { usePlayer } from "./player";
import { playSound, useTitleCount } from "./signs";

const toastMs = 5000;
const idleHideMs = 7000;

type Mode = "quiet" | "toast" | "open";
type Latest = { id: string; userId: string; name: string; text: string };

export function App() {
  const { room, prefs } = useServices();
  const roomState = useStore(room);
  const { resolved } = useStore(prefs);
  const inGroup = !!roomState.room?.inGroup;
  const groupId = roomState.room?.groupId;
  const [mode, setMode] = useState<Mode>("quiet");
  const { unread } = roomState;
  const [latest, setLatest] = useState<Latest | null>(null);
  const [target, setTarget] = useState<HTMLElement>(portalTarget);
  const lastActivity = useRef(Date.now());
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const player = usePlayer();
  const floating = resolved.layout === "floating";
  const open = mode === "open";

  const openChat = useCallback(() => {
    setMode("open");
    lastActivity.current = Date.now();
  }, []);
  const closeChat = useCallback(() => setMode("quiet"), []);
  const toggle = useCallback(
    () => (modeRef.current === "open" ? closeChat() : openChat()),
    [openChat, closeChat],
  );

  useEffect(() => {
    const sync = () => setTarget(portalTarget());
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    setLatest(null);
    if (!inGroup) setMode("quiet");
  }, [inGroup, groupId]);

  useEffect(
    () =>
      room.onSignal((signal) => {
        if (signal.kind === "deleted")
          setLatest((shown) => (shown?.id === signal.id ? null : shown));
        if (signal.kind !== "message" || signal.mine) return;
        if (prefs.getState().user.sound) playSound();
        if (floating || modeRef.current === "open") return;
        setLatest({
          id: signal.event.id,
          userId: signal.event.userId,
          name: signal.event.userName || "Someone",
          text: signal.event.text,
        });
        setMode("toast");
      }),
    [room, prefs, floating],
  );

  useEffect(() => {
    const look = () => room.setLooking(open && !document.hidden);
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [room, open]);

  useTitleCount(unread);

  useEffect(() => {
    if (mode !== "toast") return;
    const timer = setTimeout(() => setMode("quiet"), toastMs);
    return () => clearTimeout(timer);
  }, [mode, latest]);

  useEffect(() => {
    if (!floating || mode !== "open" || !resolved.autoHide || !player.playing) return;
    const timer = setInterval(() => {
      const active = document.activeElement;
      const typing =
        active instanceof HTMLInputElement && active.closest(".jc-card") && active.value.length > 0;
      if (!typing && Date.now() - lastActivity.current > idleHideMs) setMode("quiet");
    }, 1000);
    return () => clearInterval(timer);
  }, [floating, mode, resolved.autoHide, player.playing]);

  useEffect(() => {
    if (!inGroup || !resolved.shortcut) return;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== "c" ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        event.repeat
      )
        return;
      if (isEditable(event.target) || (event.target as HTMLElement | null)?.closest?.(".jc"))
        return;
      event.preventDefault();
      event.stopPropagation();
      toggle();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [inGroup, resolved.shortcut, toggle]);

  const header = useHeaderSlot(true);
  const waiting = useWaiting(roomState.room?.people || []);
  usePhoneSplit(inGroup && open && player.onVideo);

  if (!inGroup)
    return (
      <HeaderButton
        {...header}
        unread={0}
        open={false}
        idle
        onClick={() => syncPlayButton()?.click()}
      />
    );

  // Jellyfin's player acts on keys that reach document: digits jump, Space pauses, and both do it for everyone.
  const guardKeys = (event: React.KeyboardEvent) => {
    if (
      isEditable(event.target) ||
      event.key === " " ||
      event.key === "Enter" ||
      event.key === "Escape"
    )
      event.stopPropagation();
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape" && !event.nativeEvent.isComposing) closeChat();
    guardKeys(event);
  };

  // Jellyfin's video player changes the volume on any wheel event that reaches document.
  const tree = (
    <div
      className="jc"
      onWheel={(event) => event.stopPropagation()}
      onKeyDown={onKeyDown}
      onKeyUp={guardKeys}
      data-theme={resolved.theme}
      data-style={resolved.messageStyle}
      data-side={resolved.messageSide}
      data-layout={resolved.layout}
      data-video={player.onVideo ? "1" : "0"}
      data-controls={player.controls ? "1" : "0"}
      data-corners={resolved.theme === "custom" ? resolved.customCorners : undefined}
      data-glass={resolved.theme === "custom" && resolved.customGlass ? "1" : undefined}
      style={{ ["--jc-w" as string]: resolved.width + "px" }}
    >
      <ReactionOverlay />
      {waiting && !open && player.onVideo && (
        <p className="jc-wait" role="status">
          {waiting}
        </p>
      )}
      {floating ? (
        <Floating
          key={groupId}
          open={open}
          side={resolved.side}
          controls={player.controls}
          onVideo={player.onVideo}
          onOpen={openChat}
          onClose={closeChat}
          onActivity={() => {
            lastActivity.current = Date.now();
          }}
        />
      ) : (
        <>
          <Dock
            open={open}
            side={resolved.side}
            width={resolved.width}
            glass={resolved.theme === "custom" && resolved.customGlass}
            inset={resolved.messageStyle === "bubbles"}
            onClose={closeChat}
          />
          {latest && (
            <button
              className="jc-toast"
              data-side={resolved.side}
              data-on={mode === "toast" ? "1" : "0"}
              inert={mode !== "toast"}
              type="button"
              onClick={openChat}
            >
              <Avatar id={latest.userId} name={latest.name} small />
              <span>
                <b>{latest.name}</b>
                {latest.text}
              </span>
            </button>
          )}
          {mode === "quiet" &&
            resolved.theme !== "jellyfin" &&
            player.onVideo &&
            player.controls && <EdgeTab side={resolved.side} unread={unread} onClick={openChat} />}
        </>
      )}
    </div>
  );

  return (
    <>
      <HeaderButton {...header} unread={unread} open={open} onClick={toggle} />
      {createPortal(tree, target)}
    </>
  );
}
