import { Clock, Context, Effect, Layer, Option } from "effect";

import { AudioArchive } from "./audio-archive.js";
import { Classifier } from "./classifier.js";
import { acceptedCorrection } from "./correction-guard.js";
import { Corrector } from "./corrector.js";
import type { Dictionary } from "./dictionary.js";
import type { NoteId } from "./note.js";
import { ProcessingFailed } from "./processing-failed.js";
import { Summarizer } from "./summarizer.js";
import { normalizeTags } from "./tags.js";
import { Transcriber } from "./transcriber.js";
import { Vault } from "./vault.js";
import type { NoteStateChange } from "./vault.js";
import type { WorkspaceId } from "./workspace.js";

export interface NoteRef {
  readonly noteId: NoteId;
  readonly workspace: WorkspaceId;
}

type Step = ProcessingFailed["step"];

const failedAt =
  (step: Step, noteId: NoteId) => (cause: { readonly message: string }) =>
    new ProcessingFailed({ noteId, reason: cause.message, step });

const uncorrected = (ref: NoteRef, error: { readonly message: string }) =>
  Effect.logWarning(
    `Kept the transcript of note ${ref.noteId} uncorrected: ${error.message}`
  );

export class ProcessingSteps extends Context.Service<
  ProcessingSteps,
  {
    readonly classify: (ref: NoteRef) => Effect.Effect<void, ProcessingFailed>;
    readonly fail: (
      ref: NoteRef,
      error: ProcessingFailed
    ) => Effect.Effect<void>;
    readonly finish: (ref: NoteRef) => Effect.Effect<void>;
    readonly transcribe: (
      ref: NoteRef
    ) => Effect.Effect<void, ProcessingFailed>;
  }
>()("@fonoteka/core/ProcessingSteps", {
  make: Effect.gen(function* makeProcessingSteps() {
    const vault = yield* Vault;
    const archive = yield* AudioArchive;
    const transcriber = yield* Transcriber;
    const classifier = yield* Classifier;
    const summarizer = yield* Summarizer;
    const corrector = yield* Corrector;

    const enter = Effect.fn("ProcessingSteps.enter")(function* enter(
      ref: NoteRef,
      change: Pick<NoteStateChange, "failure" | "state">
    ) {
      const at = yield* Clock.currentTimeMillis;

      yield* vault.recordState(ref.workspace, ref.noteId, {
        ...change,
        at,
        attempt: 0,
      });
    });

    const correct = Effect.fn("ProcessingSteps.correct")(
      function* correct(
        ref: NoteRef,
        transcript: string,
        dictionary: Dictionary
      ) {
        if (
          corrector.model === null ||
          dictionary.length === 0 ||
          transcript.trim() === ""
        ) {
          return;
        }

        const settings = yield* vault.getSettings(ref.workspace);

        if (!settings.correctTranscripts) {
          return;
        }

        const correction = yield* corrector.correct(transcript, dictionary);

        const accepted = acceptedCorrection(
          transcript,
          correction.text,
          dictionary
        );

        if (accepted === null) {
          yield* Effect.logInfo(
            `Kept the transcript of note ${ref.noteId}: the correction changed nothing, or changed more than dictionary words.`
          );

          return;
        }

        yield* vault.saveCorrection(
          ref.workspace,
          ref.noteId,
          { model: correction.model, text: accepted },
          yield* Clock.currentTimeMillis
        );
      },
      (effect, ref) =>
        effect.pipe(
          Effect.catchTags({
            CorrectionFailed: (error) => uncorrected(ref, error),
            VaultUnavailable: (error) => uncorrected(ref, error),
          })
        )
    );

    const transcribe = Effect.fn("ProcessingSteps.transcribe")(
      function* transcribe(ref: NoteRef) {
        const fail = failedAt("transcribing", ref.noteId);

        yield* enter(ref, { failure: null, state: "transcribing" }).pipe(
          Effect.mapError(fail)
        );

        const audioKey = yield* vault
          .findAudioKey(ref.workspace, ref.noteId)
          .pipe(Effect.mapError(fail));

        if (Option.isNone(audioKey)) {
          return yield* fail({ message: "The note has no stored audio." });
        }

        const audio = yield* archive
          .get(ref.workspace, audioKey.value)
          .pipe(Effect.mapError(fail));

        const dictionary = yield* vault
          .getDictionary(ref.workspace)
          .pipe(Effect.mapError(fail));

        const transcription = yield* transcriber
          .transcribe(audio, "audio/wav", dictionary)
          .pipe(Effect.mapError(fail));

        yield* vault
          .saveTranscript(
            ref.workspace,
            ref.noteId,
            transcription,
            yield* Clock.currentTimeMillis
          )
          .pipe(Effect.mapError(fail));

        return yield* correct(ref, transcription.text, dictionary);
      }
    );

    const classify = Effect.fn("ProcessingSteps.classify")(function* classify(
      ref: NoteRef
    ) {
      if (!classifier.enabled && !summarizer.enabled) {
        return;
      }

      const fail = failedAt("classifying", ref.noteId);

      const tags = classifier.enabled
        ? yield* vault.getTaxonomy(ref.workspace).pipe(Effect.mapError(fail))
        : [];

      const classifyTags = classifier.enabled && tags.length > 0;

      if (!classifyTags && !summarizer.enabled) {
        return;
      }

      yield* enter(ref, { failure: null, state: "classifying" }).pipe(
        Effect.mapError(fail)
      );

      const note = yield* vault
        .getNote(ref.workspace, ref.noteId)
        .pipe(Effect.mapError(fail));

      const transcript = Option.flatMapNullishOr(
        note,
        (found) => found.transcript
      );

      if (Option.isNone(transcript) || transcript.value.trim() === "") {
        return;
      }

      const classification = classifyTags
        ? yield* classifier
            .classify(transcript.value, tags)
            .pipe(Effect.mapError(fail))
        : undefined;

      const text = summarizer.enabled
        ? yield* summarizer
            .summarize(transcript.value)
            .pipe(Effect.mapError(fail))
        : undefined;

      const models = [
        ...(text === undefined ? [] : [`text:${text.model}`]),
        ...(classification === undefined ? [] : [classification.model]),
      ];

      yield* vault
        .saveClassification(
          ref.workspace,
          ref.noteId,
          {
            model: models.join(";"),
            summary: text?.summary ?? "",
            tags: normalizeTags(classification?.tags ?? []),
            title: text?.title ?? "",
          },
          yield* Clock.currentTimeMillis
        )
        .pipe(Effect.mapError(fail));
    });

    const finish = (ref: NoteRef) =>
      enter(ref, { failure: null, state: "ready" }).pipe(
        // oxlint-disable-next-line promise/prefer-await-to-callbacks -- Oxlint mistakes this Effect handler for an async Promise callback.
        Effect.catchTag("VaultUnavailable", (cause) =>
          Effect.logWarning(cause.message)
        )
      );

    const fail = (ref: NoteRef, error: ProcessingFailed) =>
      enter(ref, { failure: error.message, state: "failed" }).pipe(
        // oxlint-disable-next-line promise/prefer-await-to-callbacks -- Oxlint mistakes this Effect handler for an async Promise callback.
        Effect.catchTag("VaultUnavailable", (cause) =>
          Effect.logWarning(cause.message)
        )
      );

    return { classify, fail, finish, transcribe } as const;
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
