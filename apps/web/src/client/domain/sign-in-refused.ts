import { Schema } from "effect";

export class SignInRefused extends Schema.TaggedError<SignInRefused>()(
  "SignInRefused",
  { reason: Schema.String }
) {
  override get message(): string {
    return this.reason;
  }
}
