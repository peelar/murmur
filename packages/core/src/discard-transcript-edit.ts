import { implement } from "@fonoteka/capability/implement";
import { Effect, Option } from "effect";

import { discardTranscriptEditContract } from "./contracts.js";
import { NoteNotFound } from "./note-not-found.js";
import { Vault } from "./vault.js";
import { visibleNote } from "./visible-note.js";
import { canEditTranscript, CurrentWorkspace } from "./workspace.js";

type DiscardTranscriptEditInput =
  typeof discardTranscriptEditContract.input.Type;

const runDiscardTranscriptEdit = Effect.fn("discardTranscriptEdit")(
  function* discardTranscriptEdit({ noteId }: DiscardTranscriptEditInput) {
    const caller = yield* CurrentWorkspace;
    const note = yield* visibleNote(noteId);

    if (!canEditTranscript(caller, note)) {
      return yield* new NoteNotFound({ noteId, workspace: caller.id });
    }

    const vault = yield* Vault;
    const discarded = yield* vault.discardTranscriptEdit(caller.id, noteId);

    return yield* Option.match(discarded, {
      onNone: () =>
        Effect.fail(new NoteNotFound({ noteId, workspace: caller.id })),
      onSome: Effect.succeed,
    });
  }
);

export const discardTranscriptEdit = implement(
  discardTranscriptEditContract,
  runDiscardTranscriptEdit
);
