import { Context, Deferred, Effect, Layer } from "effect";
import type { Scope } from "effect";

import { toWav } from "../../client/audio.js";
import { t } from "../../client/i18n/messages.js";
import { MicrophoneFailed } from "./microphone-failed.js";
import { TakeUnprepared } from "./take-unprepared.js";

export const MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const;

export const TIMESLICE_MS = 1000;

export const MIC_CONSTRAINTS = {
  audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  video: false,
} as const satisfies MediaStreamConstraints;

export interface Support {
  readonly mediaDevices: boolean;
  readonly mediaRecorder: boolean;
  readonly secure: boolean;
}

export const unavailableReason = ({
  mediaDevices,
  mediaRecorder,
  secure,
}: Support) => {
  if (!secure || !mediaDevices) {
    return t.record.needsHttps;
  }

  return mediaRecorder ? null : t.record.noRecorder;
};

export const micFailureReason = (denied: boolean) =>
  denied ? t.record.micDenied : t.record.micUnavailable;

export const pickMimeType = (supported: (type: string) => boolean) =>
  MIME_TYPES.find((type) => supported(type));

export const levelOf = (samples: Float32Array) => {
  let sum = 0;

  for (const sample of samples) {
    sum += sample * sample;
  }

  return samples.length === 0
    ? 0
    : Math.min(1, Math.sqrt(sum / samples.length) * 4);
};

export const smoothLevel = (previous: number, level: number) =>
  previous * 0.8 + level * 0.2;

export interface Session {
  readonly finished: Effect.Effect<Blob>;
  readonly level: () => number;
  readonly stop: () => void;
}

export class Microphone extends Context.Service<
  Microphone,
  {
    readonly open: Effect.Effect<Session, MicrophoneFailed, Scope.Scope>;
    readonly prepare: (source: Blob) => Effect.Effect<Blob, TakeUnprepared>;
  }
>()("@fonoteka/web/record/Microphone") {
  static readonly layer = Layer.sync(Microphone, () =>
    Microphone.of({
      open: Effect.gen(function* openMicrophone() {
        const reason = unavailableReason({
          mediaDevices: "mediaDevices" in navigator,
          mediaRecorder: "MediaRecorder" in window,
          secure: window.isSecureContext,
        });

        if (reason !== null) {
          return yield* new MicrophoneFailed({ reason });
        }

        const stream = yield* Effect.acquireRelease(
          Effect.tryPromise({
            catch: (error) =>
              new MicrophoneFailed({
                reason: micFailureReason(
                  error instanceof DOMException &&
                    error.name === "NotAllowedError"
                ),
              }),
            // @effect-diagnostics-next-line asyncFunction:off -- Microphone permission is a native browser promise.
            try: async () =>
              await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS),
          }),
          (opened) =>
            Effect.sync(() => {
              for (const track of opened.getTracks()) {
                track.stop();
              }
            })
        );

        const context = yield* Effect.acquireRelease(
          Effect.sync(() => new AudioContext()),
          (opened) =>
            // @effect-diagnostics-next-line asyncFunction:off -- Closing an AudioContext is a native browser promise.
            Effect.tryPromise(async () => {
              await opened.close();
            }).pipe(Effect.ignore)
        );

        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);

        const mimeType = pickMimeType((type) =>
          MediaRecorder.isTypeSupported(type)
        );

        const recorder =
          mimeType === undefined
            ? new MediaRecorder(stream)
            : new MediaRecorder(stream, { mimeType });

        const chunks: Blob[] = [];
        const finished = yield* Deferred.make<Blob>();

        const collect = (event: BlobEvent) => {
          if (event.data.size > 0) {
            chunks.push(event.data);
          }
        };

        const finish = () => {
          Deferred.doneUnsafe(
            finished,
            Effect.succeed(new Blob(chunks, { type: recorder.mimeType }))
          );
        };

        yield* Effect.acquireRelease(
          Effect.sync(() => {
            recorder.addEventListener("dataavailable", collect);
            recorder.addEventListener("stop", finish);
            recorder.start(TIMESLICE_MS);
          }),
          () =>
            Effect.sync(() => {
              recorder.removeEventListener("stop", finish);
              recorder.removeEventListener("dataavailable", collect);

              if (recorder.state !== "inactive") {
                recorder.stop();
              }
            })
        );

        return {
          finished: Deferred.await(finished),
          level: () => {
            analyser.getFloatTimeDomainData(samples);

            return levelOf(samples);
          },
          stop: () => {
            if (recorder.state === "recording") {
              recorder.stop();
            }
          },
        };
      }),
      prepare: (source) =>
        Effect.tryPromise({
          catch: (error) =>
            new TakeUnprepared({
              reason:
                error instanceof Error
                  ? error.message
                  : t.record.couldntPrepare,
            }),
          // @effect-diagnostics-next-line asyncFunction:off -- WAV conversion decodes audio with native Web Audio promises.
          try: async () => await toWav(source),
        }),
    })
  );
}
