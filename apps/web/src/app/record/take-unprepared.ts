import { Schema } from "effect";

export class TakeUnprepared extends Schema.TaggedError<TakeUnprepared>()(
  "TakeUnprepared",
  { reason: Schema.String }
) {
  override get message(): string {
    return this.reason;
  }
}
