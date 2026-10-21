import { Schema } from "effect";

export class Forbidden extends Schema.TaggedError<Forbidden>()("Forbidden", {
  reason: Schema.String,
}) {
  override get message(): string {
    return this.reason;
  }
}

export const ForbiddenResponse = Forbidden.annotate({ httpApiStatus: 403 });
