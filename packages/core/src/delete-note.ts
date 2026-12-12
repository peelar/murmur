import { implement } from "@fonoteka/capability/implement";
import { Effect, Option } from "effect";

import { AudioArchive } from "./audio-archive.js";
import { deleteNoteContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { canDelete, CurrentWorkspace } from "./workspace.js";

type DeleteNoteInput = typeof deleteNoteContract.input.Type;

const runDeleteNote = Effect.fn("deleteNote")(function* deleteNote({
  noteId,
}: DeleteNoteInput) {
  const caller = yield* CurrentWorkspace;
  const vault = yield* Vault;
  const archive = yield* AudioArchive;
  const found = yield* vault.getNote(caller.id, noteId);

  if (Option.isNone(found) || !canDelete(caller, found.value)) {
    return { deleted: false };
  }

  const audioKey = yield* vault.deleteNote(caller.id, noteId);

  if (Option.isNone(audioKey)) {
    return { deleted: false };
  }

  yield* archive.remove(caller.id, audioKey.value);

  return { deleted: true };
});

export const deleteNote = implement(deleteNoteContract, runDeleteNote);
