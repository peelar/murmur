import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { NoteMarksStore } from "./note-marks-store.js";
import { NoteMarksTag } from "./note-marks.js";

export class MarkNoteOpened extends Command.Service<MarkNoteOpened>()(
  "note-marks/mark-note-opened",
  {
    args: { noteId: Schema.String },
    invalidates: () => [NoteMarksTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* markNoteOpened() {
      const store = yield* NoteMarksStore;

      return ({ noteId }) => store.open(noteId);
    })
  );
}
