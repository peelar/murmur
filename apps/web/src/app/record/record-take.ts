import { Clock, Effect, Predicate, Queue, Schema, Stream } from "effect";
import { SecureRandom } from "effect/crypto";
import { Mount, UiSchema } from "effect/ui";
import { HtmlSubscription } from "effect/ui/html";

import { MAX_RECORDING_SECONDS } from "../../client/wav.js";
import { IdempotencyKeySchema } from "./keep-take.js";
import { Microphone, smoothLevel } from "./microphone.js";
import { Takes } from "./takes.js";

export const TakeReport = UiSchema.TaggedEnum({
  Began: { key: IdempotencyKeySchema, recordedAt: Schema.Finite },
  Failed: { reason: Schema.String, rescue: Schema.NullOr(Schema.String) },
  Prepared: { url: Schema.String },
  Stopped: {},
  Ticked: { seconds: Schema.Int },
});

export const RecordTake = Mount.makeStream(
  "RecordTake",
  { args: { stopping: Schema.Boolean, take: Schema.Int } },
  (node: HTMLElement, { take }, changes) =>
    Stream.callback<
      typeof TakeReport.Type,
      never,
      Microphone | SecureRandom.SecureRandom | Takes
    >((queue) => {
      const report = (value: typeof TakeReport.Type) => {
        Queue.offerUnsafe(queue, value);
      };

      return Effect.gen(function* recordTake() {
        const microphone = yield* Microphone;
        const takes = yield* Takes;
        const frames = yield* HtmlSubscription.AnimationFrames;
        const random = yield* SecureRandom.SecureRandom;

        const source = yield* Effect.scoped(
          Effect.gen(function* listen() {
            const session = yield* microphone.open;

            const key = yield* random
              .uuidV4()
              .pipe(
                Effect.flatMap(
                  Schema.decodeUnknownEffect(IdempotencyKeySchema)
                ),
                Effect.orDie
              );

            const recordedAt = yield* Clock.currentTimeMillis;
            const began = frames.now();
            let level = 0;
            let shown = 0;

            report(TakeReport.Began({ key, recordedAt }));

            yield* Effect.acquireRelease(
              Effect.sync(() =>
                frames.listen((time) => {
                  level = smoothLevel(level, session.level());
                  node.style.setProperty("--level", level.toFixed(3));
                  const elapsed = Math.floor((time - began) / 1000);

                  if (elapsed !== shown) {
                    shown = elapsed;
                    report(TakeReport.Ticked({ seconds: elapsed }));
                  }

                  if (elapsed >= MAX_RECORDING_SECONDS) {
                    session.stop();
                  }
                })
              ),
              (unlisten) => Effect.sync(unlisten)
            );

            yield* Stream.runForEach(changes, ({ stopping }) =>
              Effect.sync(() => {
                if (stopping) {
                  session.stop();
                }
              })
            ).pipe(Effect.forkScoped);

            return yield* session.finished;
          })
        );

        report(TakeReport.Stopped());

        const prepared = yield* microphone.prepare(source).pipe(Effect.result);

        if (Predicate.isTagged(prepared, "Success")) {
          const url = yield* takes.hold(take, prepared.success);
          report(TakeReport.Prepared({ url }));

          return;
        }

        const rescue = yield* takes.hold(take, source);
        report(TakeReport.Failed({ reason: prepared.failure.reason, rescue }));
      }).pipe(
        Effect.catchTag("MicrophoneFailed", ({ reason }) =>
          Effect.sync(() => {
            report(TakeReport.Failed({ reason, rescue: null }));
          })
        )
      );
    })
);
