import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { toWav } from "../../client/audio.js";
import { t } from "../../client/i18n/messages.js";
import {
  MAX_RECORDING_SECONDS,
  MAX_WAV_BYTES,
  WAV_SAMPLE_RATE,
} from "../../client/wav.js";
import { IdempotencyKeySchema } from "../record/keep-take.js";
import { ImportFiles } from "./import-files.js";
import { importKey } from "./import-key.js";
import { readMovieHeader } from "./movie-header.js";

const tooLong = t.importing.tooLong(Math.floor(MAX_RECORDING_SECONDS / 60));

const fitsOneNote = (seconds: number) =>
  Math.ceil(seconds * WAV_SAMPLE_RATE) * 2 + 44 <= MAX_WAV_BYTES;

export class PrepareRecording extends Command.Service<PrepareRecording>()(
  "import/PrepareRecording",
  {
    args: { id: Schema.Int, owner: Schema.String },
    error: Schema.String,
    success: IdempotencyKeySchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* prepareRecordingLayer() {
      const held = yield* ImportFiles;

      return ({ id, owner }) =>
        Effect.gen(function* prepareRecording() {
          const file = yield* held.get(id);

          if (file === undefined) {
            return yield* Effect.fail(t.importing.unreadable);
          }

          const { seconds } = yield* readMovieHeader(file);

          if (seconds !== undefined && !fitsOneNote(seconds)) {
            return yield* Effect.fail(tooLong);
          }

          const bytes = yield* Effect.tryPromise({
            catch: () => t.importing.unreadable,
            // @effect-diagnostics-next-line asyncFunction:off -- Reading a Blob is a native browser promise.
            try: async () => await file.arrayBuffer(),
          });

          const key = yield* importKey(owner, bytes).pipe(
            Effect.mapError(() => t.importing.needsHttps)
          );

          const wav = yield* Effect.tryPromise({
            catch: (error) => {
              if (
                error instanceof Error &&
                error.message === t.record.tooLong
              ) {
                return tooLong;
              }

              return error instanceof Error &&
                error.message === t.record.noSound
                ? t.importing.noSound
                : t.importing.notAudio;
            },
            // @effect-diagnostics-next-line asyncFunction:off -- WAV conversion decodes audio with native Web Audio promises.
            try: async () => await toWav(file),
          });

          yield* held.replace(id, wav);

          return key;
        });
    })
  );
}
