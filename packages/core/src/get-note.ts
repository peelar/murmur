import { implement } from "@fonoteka/capability/implement";
import { Effect } from "effect";

import { getNoteContract } from "./contracts.js";
import { visibleNote } from "./visible-note.js";

type GetNoteInput = typeof getNoteContract.input.Type;

const runGetNote = Effect.fn("getNote")(function* getNote({
  noteId,
}: GetNoteInput) {
  return yield* visibleNote(noteId);
});

export const getNote = implement(getNoteContract, runGetNote);
