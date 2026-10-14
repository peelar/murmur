import { Schema } from "effect";

export class Unauthenticated extends Schema.TaggedError<Unauthenticated>()(
  "Unauthenticated",
  { reason: Schema.String }
) {
  override get message(): string {
    return this.reason;
  }
}

export const UnauthenticatedResponse = Unauthenticated.annotate({
  httpApiStatus: 401,
});
