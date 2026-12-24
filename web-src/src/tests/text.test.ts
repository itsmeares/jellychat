import { expect, it } from "vitest";
import { mentionAt, splitText } from "../core/text";

const names = ["maya", "Åsa Lindqvist", "Åsa", "x.y"];
const kinds = (text: string) =>
  splitText(text, names)
    .filter((part) => part.kind !== "text")
    .map((part) => part.kind + " " + part.text);

it("keeps every character of the message", () => {
  const text = "hey @maya, look (https://a.b/c_(d)) at 1:23:45!";
  expect(
    splitText(text, names)
      .map((part) => part.text)
      .join(""),
  ).toBe(text);
  expect(kinds(text)).toEqual(["mention @maya", "link https://a.b/c_(d)", "time 1:23:45"]);
});

it("only makes web addresses into links", () => {
  expect(
    kinds("see https://a.b/x?t=1:23, http://c.d. javascript:alert(1) https:// xhttps://a.b"),
  ).toEqual(["link https://a.b/x?t=1:23", "link http://c.d"]);
});

it("does not take clock times, scores and versions for movie times", () => {
  expect(kinds("8:47 pm 8:47pm 16:9 1:75 1:23:456 v1:23 0.1:23")).toEqual([]);
  expect(splitText("1:02:03", [])).toEqual([{ kind: "time", text: "1:02:03", seconds: 3723 }]);
});

it("finds people by their full name, in any case", () => {
  expect(splitText("@MAYA", names)).toEqual([{ kind: "mention", text: "@MAYA", name: "maya" }]);
  expect(kinds("@Åsa Lindqvist @Åsa @mayan me@maya @xzy @tomas")).toEqual([
    "mention @Åsa Lindqvist",
    "mention @Åsa",
  ]);
});

it("finds names with any sign in them", () => {
  for (const sign of "!#$%&'()*+,-./:;<=>?@[\\]^`{|}~") {
    const name = `Jean${sign}Luc`;
    expect(splitText(`hi @${name} there`, [name])[1]).toEqual({
      kind: "mention",
      text: "@" + name,
      name,
    });
  }
});

it("offers names for the word before the cursor", () => {
  expect(mentionAt("hi @lind", 8, names)).toEqual({ start: 3, names: ["Åsa Lindqvist"] });
  expect(mentionAt("@as", 3, names)?.names).toEqual(["Åsa Lindqvist", "Åsa"]);
  expect(mentionAt("@as", 0, names)).toBeNull();
  expect(mentionAt("@maya hello", 11, names)).toBeNull();
  expect(mentionAt("mail me@ma", 10, names)).toBeNull();
});
