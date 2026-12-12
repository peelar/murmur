import type { Note } from "./note.js";

export const UNTITLED_NOTE = "Recording";

const TITLE_LIMIT = 80;

const clean = (text: string | null) =>
  text?.replaceAll(/\s+/gu, " ").trim() ?? "";

const firstSentence = (flat: string) => {
  const end = flat.search(/[.!?…](?:\s|$)/u);
  const sentence = end === -1 ? flat : flat.slice(0, end + 1);

  if (sentence.length <= TITLE_LIMIT) {
    return sentence;
  }

  const cut = sentence.slice(0, TITLE_LIMIT);
  const space = cut.lastIndexOf(" ");

  return `${(space > TITLE_LIMIT / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/u, "")}…`;
};

export const noteTitle = (note: Pick<Note, "title" | "transcript">): string => {
  const title = clean(note.title);

  if (title !== "") {
    return title;
  }

  const transcript = clean(note.transcript);

  return transcript === "" ? UNTITLED_NOTE : firstSentence(transcript);
};
