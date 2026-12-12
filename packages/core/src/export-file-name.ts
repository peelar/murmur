import { DateTime } from "effect";

import { noteTitle, UNTITLED_NOTE } from "./note-title.js";
import type { Note } from "./note.js";

export const MAX_FILE_TITLE_BYTES = 120;

const UNSAFE_CHARACTERS = /[\p{Cc}\p{Cs}<>:"/\\|?*#^[\]]/gu;

const encoder = new TextEncoder();

const withinBytes = (text: string, limit: number) => {
  let kept = "";
  let size = 0;

  for (const character of text) {
    size += encoder.encode(character).byteLength;

    if (size > limit) {
      return kept;
    }

    kept += character;
  }

  return kept;
};

const trimEdges = (text: string) =>
  text.replace(/^[\s.]+/u, "").replace(/[\s.]+$/u, "");

export const fileTitle = (title: string): string => {
  const flat = title
    .normalize("NFC")
    .replaceAll(UNSAFE_CHARACTERS, " ")
    .replaceAll(/\s+/gu, " ");

  const safe = trimEdges(withinBytes(trimEdges(flat), MAX_FILE_TITLE_BYTES));

  return safe === "" ? UNTITLED_NOTE : safe;
};

const padded = (value: number, width: number) =>
  String(value).padStart(width, "0");

export interface ExportFileNames {
  readonly folder: string;
  readonly stems: readonly [string, string, string];
}

export const exportFileNames = (
  note: Pick<Note, "id" | "recordedAt" | "title" | "transcript">
): ExportFileNames => {
  const recorded = DateTime.toPartsUtc(DateTime.makeUnsafe(note.recordedAt));
  const folder = padded(recorded.year, 4);
  const date = `${folder}-${padded(recorded.month, 2)}-${padded(recorded.day, 2)}`;
  const time = `${padded(recorded.hour, 2)}${padded(recorded.minute, 2)}`;
  const stem = `${date} ${time} ${fileTitle(noteTitle(note))}`;

  return {
    folder,
    stems: [stem, `${stem} (${note.id.slice(-8)})`, `${stem} (${note.id})`],
  };
};
