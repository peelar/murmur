import { implement } from "@fonoteka/capability/implement";
import { Effect, Option } from "effect";

import { setNoteVisibilityContract } from "./contracts.js";
import { NoteNotFound } from "./note-not-found.js";
import { Vault } from "./vault.js";
import { visibleNote } from "./visible-note.js";
import { canChangeVisibility, CurrentWorkspace } from "./workspace.js";

type SetVisibilityInput = typeof setNoteVisibilityContract.input.Type;

const runSetNoteVisibility = Effect.fn("setNoteVisibility")(
  function* setNoteVisibility({ noteId, visibility }: SetVisibilityInput) {
    const caller = yield* CurrentWorkspace;
    const note = yield* visibleNote(noteId);

    if (!canChangeVisibility(caller, note)) {
      return yield* new NoteNotFound({ noteId, workspace: caller.id });
    }

    const vault = yield* Vault;

    const owner =
      note.ownerId === null && visibility === "private"
        ? Option.fromNullishOr(caller.person)
        : Option.none();

    const changed = yield* vault.setVisibility(
      caller.id,
      noteId,
      visibility,
      owner
    );

    return yield* Option.match(changed, {
      onNone: () =>
        Effect.fail(new NoteNotFound({ noteId, workspace: caller.id })),
      onSome: Effect.succeed,
    });
  }
);

export const setNoteVisibility = implement(
  setNoteVisibilityContract,
  runSetNoteVisibility
);
