import { Effect } from "effect";
import { Query } from "effect/ui";

import { NoteMarksStore } from "./note-marks-store.js";
import { NoteMarksSchema, NoteMarksTag } from "./note-marks.js";

export class GetNoteMarks extends Query.Service<GetNoteMarks>()(
  "note-marks/get-note-marks",
  {
    staleTime: Infinity,
    success: NoteMarksSchema,
    tags: [NoteMarksTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* getNoteMarks() {
      const store = yield* NoteMarksStore;

      return () => store.read;
    })
  );
}
