import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { NoteIdSchema, NotesTag } from "../../client/domain/note.js";
import { CaptureNote } from "../../client/fonoteka-browser/commands/capture-note.js";
import { describeFailure, t } from "../../client/i18n/messages.js";
import { IdempotencyKeySchema } from "../record/keep-take.js";
import { ImportFiles } from "./import-files.js";

export class UploadRecording extends Command.Service<UploadRecording>()(
  "import/UploadRecording",
  {
    args: {
      id: Schema.Int,
      key: IdempotencyKeySchema,
      recordedAt: Schema.Finite,
    },
    error: Schema.String,
    invalidates: () => [NotesTag],
    success: Schema.Struct({ duplicate: Schema.Boolean, noteId: NoteIdSchema }),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* uploadRecordingLayer() {
      const held = yield* ImportFiles;
      const capture = yield* CaptureNote;

      return ({ id, key, recordedAt }) =>
        Effect.gen(function* uploadRecording() {
          const audio = yield* held.get(id);

          if (audio === undefined) {
            return yield* Effect.fail(t.importing.unreadable);
          }

          // @effect-diagnostics-next-line asyncFunction:off -- Reading a Blob is a native browser promise.
          const bytes = yield* Effect.promise(async () => await audio.bytes());

          const { duplicate, note } = yield* capture({
            payload: bytes,
            query: {
              contentType: "audio/wav",
              idempotencyKey: key,
              recordedAt,
              visibility: "private",
            },
          }).pipe(Effect.mapError(describeFailure));

          return { duplicate, noteId: note.id };
        }).pipe(Effect.ensuring(held.drop(id)));
    })
  );
}
