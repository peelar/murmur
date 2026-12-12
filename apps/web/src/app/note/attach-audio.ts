import { Effect, Queue, Schema, Stream } from "effect";
import { Mount, UiSchema } from "effect/ui";

export const AudioArgs = {
  playing: Schema.Boolean,
  rate: Schema.Finite,
  seekMs: Schema.Finite,
  seekRequest: Schema.Int,
  src: Schema.String,
};

export const AudioReport = UiSchema.TaggedEnum({
  Ended: {},
  Measured: { ms: Schema.Finite },
  Paused: {},
  Playing: {},
  Progressed: { ms: Schema.Finite },
});

const listen = (
  node: HTMLAudioElement,
  type: keyof HTMLMediaElementEventMap,
  listener: () => void
) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      node.addEventListener(type, listener);
    }),
    () =>
      Effect.sync(() => {
        node.removeEventListener(type, listener);
      })
  );

export const AttachAudio = Mount.makeStream(
  "AttachAudio",
  { args: AudioArgs },
  (node: HTMLAudioElement, _args, changes) =>
    Stream.callback<typeof AudioReport.Type>(
      Effect.fnUntraced(function* attachAudio(queue) {
        const report = (value: typeof AudioReport.Type) => {
          Queue.offerUnsafe(queue, value);
        };

        const measure = () => {
          if (Number.isFinite(node.duration)) {
            report(
              AudioReport.Measured({ ms: Math.round(node.duration * 1000) })
            );
          }
        };

        yield* listen(node, "play", () => {
          for (const other of node.ownerDocument.querySelectorAll("audio")) {
            if (other !== node) {
              other.pause();
            }
          }

          report(AudioReport.Playing());
        });
        yield* listen(node, "pause", () => {
          report(AudioReport.Paused());
        });
        yield* listen(node, "ended", () => {
          report(AudioReport.Ended());
        });
        yield* listen(node, "timeupdate", () => {
          report(AudioReport.Progressed({ ms: node.currentTime * 1000 }));
        });
        yield* listen(node, "loadedmetadata", measure);
        yield* listen(node, "durationchange", measure);

        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            node.pause();
          })
        );

        let applied = 0;

        const play = Effect.tryPromise(
          // @effect-diagnostics-next-line asyncFunction:off -- Media playback start is a native browser promise.
          async () => {
            await node.play();
          }
        ).pipe(
          Effect.catchTag("UnknownError", () =>
            Effect.sync(() => {
              report(AudioReport.Paused());
            })
          )
        );

        yield* Stream.runForEach(changes, (args) =>
          Effect.suspend(() => {
            if (node.getAttribute("src") !== args.src) {
              node.setAttribute("src", args.src);
            }

            node.playbackRate = args.rate;

            if (args.seekRequest !== applied) {
              applied = args.seekRequest;
              node.currentTime = args.seekMs / 1000;
            }

            if (args.playing && node.paused) {
              return Effect.asVoid(Effect.forkScoped(play));
            }

            if (!args.playing && !node.paused) {
              node.pause();
            }

            return Effect.void;
          })
        ).pipe(Effect.forkScoped);
      })
    )
);
