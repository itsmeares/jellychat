import { useEffect, useState } from "react";
import { currentUserId } from "../core/api";
import type { Person } from "../core/types";
import { Avatar } from "./Avatar";

// SyncPlay also waits for a moment after every normal jump.
const waitingDelayMs = 1500;

function names(people: Person[], self: string): string {
  const list = people.map((person) => (person.id === self ? "you" : person.name));
  if (list.length > 3) return list.length + " people";
  return list.length < 2
    ? list.join("")
    : list.slice(0, -1).join(", ") + " and " + list[list.length - 1];
}

/** "Waiting for tomas" while SyncPlay holds the movie for someone, otherwise an empty text. */
export function useWaiting(people: Person[]): string {
  const text = names(
    people.filter((person) => person.waiting),
    currentUserId(),
  );
  const [shown, setShown] = useState(false);
  const waiting = !!text;
  useEffect(() => {
    if (!waiting) {
      setShown(false);
      return;
    }
    const timer = setTimeout(() => setShown(true), waitingDelayMs);
    return () => clearTimeout(timer);
  }, [waiting]);
  return waiting && shown ? "Waiting for " + text : "";
}

export function People({ people }: { people: Person[] }) {
  const self = currentUserId();
  return (
    <ul className="jc-people">
      {people.map((person) => (
        <li key={person.id}>
          <Avatar id={person.id} name={person.name} />
          <b>
            {person.name}
            {person.id === self && <span> (you)</span>}
          </b>
          {person.waiting ? (
            <span className="wait">Loading</span>
          ) : (
            person.owner && <span>Room owner</span>
          )}
        </li>
      ))}
    </ul>
  );
}
