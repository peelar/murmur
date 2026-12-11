import { Schema } from "effect";

export class MicrophoneFailed extends Schema.TaggedError<MicrophoneFailed>()(
  "MicrophoneFailed",
  { reason: Schema.String }
) {
  override get message(): string {
    return this.reason;
  }
}
