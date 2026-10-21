import { implement } from "@murmur/capability/implement";
import { Effect, Option } from "effect";

import { AudioArchive } from "./audio-archive.js";
import { deleteNoteContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

type DeleteNoteInput = typeof deleteNoteContract.input.Type;

const runDeleteNote = Effect.fn("deleteNote")(function* deleteNote({
  noteId,
}: DeleteNoteInput) {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;
  const archive = yield* AudioArchive;
  const audioKey = yield* vault.deleteNote(workspace, noteId);

  if (Option.isNone(audioKey)) {
    return { deleted: false };
  }

  yield* archive.remove(workspace, audioKey.value);

  return { deleted: true };
});

export const deleteNote = implement(deleteNoteContract, runDeleteNote);
