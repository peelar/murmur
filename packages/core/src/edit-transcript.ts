import { implement } from "@fonoteka/capability/implement";
import { Clock, Effect, Option } from "effect";

import { editTranscriptContract } from "./contracts.js";
import { NoteNotFound } from "./note-not-found.js";
import { Vault } from "./vault.js";
import { visibleNote } from "./visible-note.js";
import { canEditTranscript, CurrentWorkspace } from "./workspace.js";

type EditTranscriptInput = typeof editTranscriptContract.input.Type;

const runEditTranscript = Effect.fn("editTranscript")(function* editTranscript({
  noteId,
  text,
}: EditTranscriptInput) {
  const caller = yield* CurrentWorkspace;
  const note = yield* visibleNote(noteId);

  if (!canEditTranscript(caller, note)) {
    return yield* new NoteNotFound({ noteId, workspace: caller.id });
  }

  const vault = yield* Vault;

  const edited = yield* vault.editTranscript(caller.id, noteId, {
    at: yield* Clock.currentTimeMillis,
    editedBy: caller.person,
    text,
  });

  return yield* Option.match(edited, {
    onNone: () =>
      Effect.fail(new NoteNotFound({ noteId, workspace: caller.id })),
    onSome: Effect.succeed,
  });
});

export const editTranscript = implement(
  editTranscriptContract,
  runEditTranscript
);
