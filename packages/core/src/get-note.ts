import { implement } from "@murmur/capability/implement";
import { Effect, Option } from "effect";

import { getNoteContract } from "./contracts.js";
import { NoteNotFound } from "./note-not-found.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

type GetNoteInput = typeof getNoteContract.input.Type;

const runGetNote = Effect.fn("getNote")(function* getNote({
  noteId,
}: GetNoteInput) {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;
  const found = yield* vault.getNote(workspace, noteId);

  return yield* Option.match(found, {
    onNone: () => Effect.fail(new NoteNotFound({ noteId, workspace })),
    onSome: Effect.succeed,
  });
});

export const getNote = implement(getNoteContract, runGetNote);
