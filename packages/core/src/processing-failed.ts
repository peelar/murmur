import { Schema } from "effect";

import { NoteIdSchema } from "./note.js";

export class ProcessingFailed extends Schema.TaggedError<ProcessingFailed>()(
  "ProcessingFailed",
  {
    noteId: NoteIdSchema,
    reason: Schema.String,
    step: Schema.Literals(["transcribing", "classifying"]),
  }
) {
  override get message(): string {
    return `Note ${this.noteId} failed while ${this.step}: ${this.reason}`;
  }
}
