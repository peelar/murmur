import { Schema } from "effect";

export class SummarizationFailed extends Schema.TaggedError<SummarizationFailed>()(
  "SummarizationFailed",
  { reason: Schema.String }
) {
  override get message(): string {
    return `Title and summary generation failed: ${this.reason}`;
  }
}
