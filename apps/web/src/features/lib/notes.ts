import type { Note } from "../../client/api.js";

const TITLE_LIMIT = 80;

const clean = (text: string | null) =>
  text?.replaceAll(/\s+/gu, " ").trim() ?? "";

export const firstSentence = (text: string) => {
  const flat = clean(text);
  const end = flat.search(/[.!?…](?:\s|$)/u);
  const sentence = end === -1 ? flat : flat.slice(0, end + 1);

  if (sentence.length <= TITLE_LIMIT) {
    return sentence;
  }

  const cut = sentence.slice(0, TITLE_LIMIT);
  const space = cut.lastIndexOf(" ");

  return `${(space > TITLE_LIMIT / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/u, "")}…`;
};

const SENTENCES_PER_PARAGRAPH = 3;

export const paragraphsOf = (text: string): readonly string[] =>
  text
    .split(/\n\s*\n|\n/u)
    .map((block) => block.trim())
    .filter((block) => block !== "")
    .flatMap((block) => {
      const sentences = block.split(/(?<=[.!?…])\s+/u);

      return Array.from(
        { length: Math.ceil(sentences.length / SENTENCES_PER_PARAGRAPH) },
        (_, index) =>
          sentences
            .slice(
              index * SENTENCES_PER_PARAGRAPH,
              (index + 1) * SENTENCES_PER_PARAGRAPH
            )
            .join(" ")
      );
    });

export interface NoteHeading {
  readonly fromTranscript: boolean;
  readonly title: string;
}

export const headingOf = (note: Note): NoteHeading => {
  const title = clean(note.title);

  if (title !== "") {
    return { fromTranscript: false, title };
  }

  const transcript = clean(note.transcript);

  return transcript === ""
    ? { fromTranscript: false, title: "Recording" }
    : { fromTranscript: true, title: firstSentence(transcript) };
};

export const previewOf = (note: Note) => {
  const summary = clean(note.summary);

  if (summary !== "") {
    return summary;
  }

  const transcript = clean(note.transcript);
  const heading = headingOf(note);

  if (!heading.fromTranscript) {
    return transcript === "" ? null : transcript;
  }

  const rest = heading.title.endsWith("…")
    ? `…${transcript.slice(heading.title.length - 1).trimStart()}`
    : transcript.slice(heading.title.length).trim();

  return rest === "" ? null : rest;
};

const PROGRESS: Readonly<Record<Note["state"], string | null>> = {
  captured: "Waiting to transcribe",
  classifying: "Adding details",
  failed: "Couldn’t process",
  linking: "Finishing up",
  ready: null,
  retrying: "Trying again",
  transcribing: "Transcribing",
};

export const progressLabel = (note: Note) => PROGRESS[note.state];
