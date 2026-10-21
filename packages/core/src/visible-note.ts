import { Effect, Option } from "effect";

import { NoteNotFound } from "./note-not-found.js";
import type { NoteId } from "./note.js";
import { Vault } from "./vault.js";
import { canRead, CurrentWorkspace } from "./workspace.js";

export const visibleNote = Effect.fn("visibleNote")(function* visibleNote(
  noteId: NoteId
) {
  const caller = yield* CurrentWorkspace;
  const vault = yield* Vault;
  const found = yield* vault.getNote(caller.id, noteId);

  if (Option.isNone(found) || !canRead(caller, found.value)) {
    return yield* new NoteNotFound({ noteId, workspace: caller.id });
  }

  return found.value;
});
