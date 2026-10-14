import { Schema } from "effect";

import { IdempotencyKeySchema } from "./note.js";

export class EmptyAudio extends Schema.TaggedError<EmptyAudio>()("EmptyAudio", {
  idempotencyKey: IdempotencyKeySchema,
}) {
  override get message(): string {
    return `Capture ${this.idempotencyKey} has no audio bytes. Send the recording as the body.`;
  }
}
