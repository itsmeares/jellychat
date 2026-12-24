import { useState } from "react";
import { pictureUrl } from "../core/api";
import { useServices } from "./context";
import { avatarStyle, initials } from "./format";
import { useStore } from "./hooks";

/** The Jellyfin profile picture, or the initials for people without one. */
export function Avatar({ id, name, small }: { id: string; name: string; small?: boolean }) {
  const tag = useStore(useServices().room).pictures[id];
  const [broken, setBroken] = useState("");
  return (
    <i className={"jc-av" + (small ? " s" : "")} style={avatarStyle(name)} aria-hidden="true">
      {tag && tag !== broken ? (
        <img src={pictureUrl(id, tag)} alt="" onError={() => setBroken(tag)} />
      ) : (
        initials(name)
      )}
    </i>
  );
}
