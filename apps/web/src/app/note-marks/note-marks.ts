import { Schema } from "effect";
import { Query } from "effect/ui";

const OPENED_LIMIT = 500;

export const NoteMarksSchema = Schema.Struct({
  opened: Schema.Array(Schema.String),
  since: Schema.Finite,
});

export type NoteMarks = typeof NoteMarksSchema.Type;

export const NoteMarksTag = Query.Tag("note-marks");

export const markOpened = (marks: NoteMarks, noteId: string): NoteMarks =>
  marks.opened.includes(noteId)
    ? marks
    : {
        opened: [noteId, ...marks.opened].slice(0, OPENED_LIMIT),
        since: marks.since,
      };
