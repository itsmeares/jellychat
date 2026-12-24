export type TextPart =
  | { kind: "text"; text: string }
  | { kind: "link"; text: string; href: string }
  | { kind: "mention"; text: string; name: string }
  | { kind: "time"; text: string; seconds: number };

const wordChar = /[\p{L}\p{N}_]/u;
const link = 'https?:\\/\\/[\\p{L}\\p{N}][^\\s<>"]*';
// Not part of a longer number, and not a time of day such as "8:47 pm".
const time = "\\d{1,3}:[0-5]\\d(?::[0-5]\\d)?(?![\\p{L}\\d]|:\\d|\\s[ap]\\.?m\\b)";

function escape(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** "Look (https://a.b/c)." ends the link before the bracket and the dot. */
function trimLink(url: string): string {
  let end = url.length;
  const opened = url.split("(").length;
  while (
    /[.,!?;:'*]/.test(url[end - 1]) ||
    (url[end - 1] === ")" && url.slice(0, end).split(")").length > opened)
  )
    end--;
  return url.slice(0, end);
}

function toSeconds(text: string): number {
  return text.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/** Find the links, the movie times and the names of people in a message. */
export function splitText(text: string, names: string[]): TextPart[] {
  const known = names
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join("|");
  const pattern = new RegExp(
    [link, time, known && `@(?:${known})(?![\\p{L}\\p{N}_])`].filter(Boolean).join("|"),
    "giu",
  );
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(pattern)) {
    const before = text[match.index - 1] || "";
    const isTime = /^\d/.test(match[0]);
    if (wordChar.test(before) || (isTime && /[:.]/.test(before))) continue;
    let found = match[0];
    let part: TextPart;
    if (isTime) {
      part = { kind: "time", text: found, seconds: toSeconds(found) };
    } else if (found.startsWith("@")) {
      const name = found.slice(1);
      part = {
        kind: "mention",
        text: found,
        name: names.find((item) => item.toLowerCase() === name.toLowerCase()) || name,
      };
    } else {
      found = trimLink(found);
      part = { kind: "link", text: found, href: found };
    }
    if (match.index > from) parts.push({ kind: "text", text: text.slice(from, match.index) });
    parts.push(part);
    from = match.index + found.length;
  }
  if (from < text.length) parts.push({ kind: "text", text: text.slice(from) });
  return parts;
}

function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The unfinished "@to" right before the cursor, with the names it could become. */
export function mentionAt(
  text: string,
  caret: number,
  names: string[],
): { start: number; names: string[] } | null {
  const typed = /(?:^|\s)@([^@]*)$/.exec(text.slice(0, caret));
  if (!typed) return null;
  const query = plain(typed[1]);
  const matches = names.filter(
    (name) =>
      plain(name).startsWith(query) ||
      plain(name)
        .split(/\s+/)
        .some((word) => word.startsWith(query)),
  );
  return matches.length ? { start: caret - typed[1].length - 1, names: matches } : null;
}
