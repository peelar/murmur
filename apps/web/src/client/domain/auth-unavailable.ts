import { Schema } from "effect";

export class AuthUnavailable extends Schema.TaggedError<AuthUnavailable>()(
  "AuthUnavailable",
  { reason: Schema.String, status: Schema.optional(Schema.Int) }
) {
  override get message(): string {
    return this.reason;
  }
}
