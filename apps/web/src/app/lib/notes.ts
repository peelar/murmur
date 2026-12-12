import type { Note } from "../../client/domain/note.js";
import { t } from "../../client/i18n/messages.js";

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

export const headingOf = (
  note: Pick<Note, "title" | "transcript">
): NoteHeading => {
  const title = clean(note.title);

  if (title !== "") {
    return { fromTranscript: false, title };
  }

  const transcript = clean(note.transcript);

  return transcript === ""
    ? { fromTranscript: false, title: t.note.untitled }
    : { fromTranscript: true, title: firstSentence(transcript) };
};

const PROGRESS: Readonly<Record<Note["state"], string | null>> = {
  captured: t.progress.captured,
  classifying: t.progress.classifying,
  failed: t.progress.failed,
  linking: t.progress.linking,
  ready: null,
  retrying: t.progress.retrying,
  transcribing: t.progress.transcribing,
};

export const progressLabel = (note: Pick<Note, "state">) =>
  PROGRESS[note.state];
