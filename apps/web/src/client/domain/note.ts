import { getNoteContract, listNotesContract } from "@murmur/core/contracts";
import { Query } from "effect/ui";

export const NotesTag = Query.Tag("notes");

export const NoteIdSchema = getNoteContract.input.fields.noteId;

export type NoteId = typeof NoteIdSchema.Type;

export const NoteSchema = getNoteContract.output;

export type Note = typeof NoteSchema.Type;

export const NoteCursorSchema = listNotesContract.input.fields.after.schema;

export type NoteCursor = typeof NoteCursorSchema.Type;
