import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { syncPlayButton } from "../core/host";
import { Icon } from "./icons";

export type HeaderSlot = { slot: HTMLElement | null; hostClass: string; iconClass: string };

// These belong to the SyncPlay button itself: its state, and the names Jellyfin finds it by.
function hostButtonClass(anchor: Element): string {
  return [...anchor.classList]
    .filter(
      (name) => !name.startsWith("Mui-") && !["headerSyncButton", "syncButton"].includes(name),
    )
    .join(" ");
}

export function useHeaderSlot(enabled: boolean): HeaderSlot {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [host, setHost] = useState({ hostClass: "", iconClass: "" });

  useEffect(() => {
    if (!enabled) {
      setSlot(null);
      return;
    }
    const element = document.createElement("span");
    element.id = "jellychat-header-slot";
    element.style.display = "contents";
    let frame = 0;
    let watched: HTMLElement | null = null;
    const place = () => {
      frame = 0;
      const anchor = syncPlayButton();
      if (anchor !== watched) {
        watched = anchor;
        hidden.disconnect();
        if (anchor) hidden.observe(anchor, { attributes: true, attributeFilter: ["class"] });
      }
      if (!anchor?.parentElement || anchor.classList.contains("hide")) {
        element.remove();
        return;
      }
      if (element.nextElementSibling !== anchor) anchor.parentElement.insertBefore(element, anchor);
      element.style.color = getComputedStyle(anchor).color;
      const next = {
        hostClass: hostButtonClass(anchor),
        iconClass: anchor.querySelector("svg")?.getAttribute("class") || "",
      };
      setHost((previous) =>
        previous.hostClass === next.hostClass && previous.iconClass === next.iconClass
          ? previous
          : next,
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    const hidden = new MutationObserver(schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    place();
    setSlot(element);
    return () => {
      observer.disconnect();
      hidden.disconnect();
      if (frame) cancelAnimationFrame(frame);
      element.remove();
      setSlot(null);
    };
  }, [enabled]);

  return { slot, ...host };
}

// Jellyfin's header buttons use a 100 ms delayed tooltip under the button. This copies that behavior.
function useTooltip() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const hide = () => {
    clearTimeout(timer.current);
    setAt(null);
  };
  const show = (button: HTMLElement) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const rect = button.getBoundingClientRect();
      setAt({ x: rect.left + rect.width / 2, y: rect.bottom });
    }, 100);
  };
  return { at, hide, show };
}

// Jellyfin's own "chat" icon: an MUI icon in the modern header, the icon font in the legacy one.
function HeaderIcon({ iconClass }: { iconClass: string }) {
  if (!iconClass) return <span className="material-icons chat" aria-hidden="true" />;
  return (
    <svg className={iconClass} viewBox="0 0 24 24" focusable="false" aria-hidden="true">
      <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2M6 9h12v2H6zm8 5H6v-2h8zm4-6H6V6h12z" />
    </svg>
  );
}

export function HeaderButton({
  slot,
  hostClass,
  iconClass,
  unread,
  open,
  idle,
  onClick,
}: HeaderSlot & { unread: number; open: boolean; idle?: boolean; onClick: () => void }) {
  const tip = useTooltip();
  if (!slot) return null;
  const label = idle
    ? "JellyChat. Join a SyncPlay group to chat."
    : unread
      ? `JellyChat, ${unread} new`
      : "JellyChat";
  return createPortal(
    <>
      <button
        className={`${hostClass} jc-hbtn`.trim()}
        type="button"
        aria-label={label}
        aria-pressed={idle ? undefined : open}
        onMouseEnter={(event) => tip.show(event.currentTarget)}
        onMouseLeave={tip.hide}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) tip.show(event.currentTarget);
        }}
        onBlur={tip.hide}
        onClick={() => {
          tip.hide();
          onClick();
        }}
      >
        <HeaderIcon iconClass={iconClass} />
        {unread > 0 && <span className="jc-count">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {tip.at &&
        createPortal(
          <div
            className="MuiTooltip-tooltip jc-tip"
            role="tooltip"
            aria-hidden="true"
            style={{ left: tip.at.x, top: tip.at.y }}
          >
            {idle ? label : "JellyChat (C)"}
          </div>,
          document.body,
        )}
    </>,
    slot,
  );
}

export function EdgeTab({
  side,
  unread,
  onClick,
}: {
  side: "left" | "right";
  unread: number;
  onClick: () => void;
}) {
  return (
    <button
      className="jc-edge"
      data-edge={side}
      type="button"
      aria-label={unread ? `Open chat, ${unread} new` : "Open chat"}
      onClick={onClick}
    >
      <Icon name="chat" />
      Chat
      {unread > 0 && <span className="jc-count">{unread > 9 ? "9+" : unread}</span>}
    </button>
  );
}
