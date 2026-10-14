import { Schema } from "effect";

export class TranscriptionFailed extends Schema.TaggedError<TranscriptionFailed>()(
  "TranscriptionFailed",
  { reason: Schema.String }
) {
  override get message(): string {
    return `Transcription failed: ${this.reason}`;
  }
}
