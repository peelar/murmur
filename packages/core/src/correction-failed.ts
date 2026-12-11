import { Schema } from "effect";

export class CorrectionFailed extends Schema.TaggedError<CorrectionFailed>()(
  "CorrectionFailed",
  { reason: Schema.String }
) {
  override get message(): string {
    return `Transcript correction failed: ${this.reason}`;
  }
}
