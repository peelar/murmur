import { Schema } from "effect";

export class EmailTaken extends Schema.TaggedError<EmailTaken>()("EmailTaken", {
  email: Schema.String,
}) {
  override get message(): string {
    return `${this.email} already has an account. Sign in instead.`;
  }
}
