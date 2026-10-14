import { Schema } from "effect";

export class ClassificationFailed extends Schema.TaggedError<ClassificationFailed>()(
  "ClassificationFailed",
  { reason: Schema.String }
) {
  override get message(): string {
    return `Classification failed: ${this.reason}`;
  }
}
