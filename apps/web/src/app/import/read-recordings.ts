import { Clock, Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { ImportFiles } from "./import-files.js";
import { recordingDate } from "./recording-date.js";

export const RecordingSchema = Schema.Struct({
  fromFile: Schema.Boolean,
  id: Schema.Int,
  name: Schema.String,
  recordedAt: Schema.Finite,
});

export type Recording = typeof RecordingSchema.Type;

export class ReadRecordings extends Command.Service<ReadRecordings>()(
  "import/ReadRecordings",
  {
    args: { files: Schema.Array(Schema.instanceOf(File)) },
    mode: "switch",
    success: Schema.Array(RecordingSchema),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* readRecordingsLayer() {
      const held = yield* ImportFiles;

      return ({ files }) =>
        Effect.gen(function* readRecordings() {
          const now = yield* Clock.currentTimeMillis;
          const chosen = yield* held.hold(files);

          // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach takes an effectful callback as its second argument.
          return yield* Effect.forEach(chosen, ({ file, id }) =>
            Effect.map(recordingDate(file, now), ({ at, fromFile }) => ({
              fromFile,
              id,
              name: file.name,
              recordedAt: at,
            }))
          );
        });
    })
  );
}
