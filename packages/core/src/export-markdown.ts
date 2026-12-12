import { DateTime } from "effect";

import type { NoteProvenance } from "./note-provenance.js";
import { noteTitle } from "./note-title.js";
import type { Note } from "./note.js";

const TITLE_MODEL_PREFIX = "text:";

const escapeCodePoint = (character: string) =>
  `\\u${(character.codePointAt(0) ?? 0).toString(16).padStart(4, "0")}`;

export const yamlString = (value: string): string =>
  JSON.stringify(value).replaceAll(
    /[\u007F-\u009F\u2028\u2029\uFEFF]/gu,
    escapeCodePoint
  );

const iso = (epochMillis: number) =>
  DateTime.formatIso(DateTime.makeUnsafe(epochMillis));

const text = (key: string, value: string | null) =>
  value === null || value.trim() === "" ? [] : [`${key}: ${yamlString(value)}`];

const titleModel = (note: Note, model: string | null) => {
  if (model === null || (note.title ?? "").trim() === "") {
    return null;
  }

  const named = model
    .split(";")
    .find((part) => part.startsWith(TITLE_MODEL_PREFIX));

  return named === undefined ? model : named.slice(TITLE_MODEL_PREFIX.length);
};

export const frontMatterStart = (noteId: string): string =>
  `---\nid: ${yamlString(noteId)}\n`;

export interface NoteDocument {
  readonly audioFile: string;
  readonly note: Note;
  readonly provenance: NoteProvenance;
}

export const noteMarkdown = ({
  audioFile,
  note,
  provenance,
}: NoteDocument): string => {
  const title = noteTitle(note);
  const summary = (note.summary ?? "").trim();
  const transcript = (note.transcript ?? "").trim();

  const frontMatter = [
    `title: ${yamlString(title)}`,
    `recorded: ${iso(note.recordedAt)}`,
    ...text("recorded_by", note.ownerName),
    ...text("device", note.deviceName),
    ...(note.durationMs === null
      ? []
      : [`duration_seconds: ${note.durationMs / 1000}`]),
    `audience: ${note.visibility}`,
    `state: ${note.state}`,
    ...(note.tags.length === 0
      ? ["tags: []"]
      : ["tags:", ...note.tags.map((tag) => `  - ${yamlString(tag)}`)]),
    ...text("language", provenance.language),
    ...text("transcript_model", provenance.transcriptModel),
    ...text("correction_model", provenance.correctionModel),
    ...(provenance.editedAt === null
      ? []
      : [`transcript_edited: ${iso(provenance.editedAt)}`]),
    ...text("title_model", titleModel(note, provenance.classificationModel)),
  ];

  const sections = [
    `# ${title}`,
    `![[${audioFile}]]`,
    ...(summary === "" ? [] : ["## Summary", summary]),
    ...(transcript === "" ? [] : ["## Transcript", transcript]),
  ];

  return `${frontMatterStart(note.id)}${frontMatter.join("\n")}\n---\n\n${sections.join("\n\n")}\n`;
};
