import { Context, Effect, Layer } from "effect";

import type { Dictionary } from "./dictionary.js";
import type { AudioContentType } from "./note.js";
import { TranscriptionFailed } from "./transcription-failed.js";

export interface Transcription {
  readonly language: string | null;
  readonly model: string;
  readonly text: string;
}

export class Transcriber extends Context.Service<
  Transcriber,
  {
    readonly enabled: boolean;
    readonly transcribe: (
      audio: Uint8Array,
      contentType: AudioContentType,
      dictionary: Dictionary
    ) => Effect.Effect<Transcription, TranscriptionFailed>;
  }
>()("@fonoteka/core/Transcriber") {
  static readonly disabledLayer = Layer.succeed(this, {
    enabled: false,
    transcribe: () =>
      Effect.fail(
        new TranscriptionFailed({
          reason:
            "No transcriber is configured. Set FONOTEKA_TRANSCRIBER_URL to an OpenAI-compatible endpoint.",
        })
      ),
  });
}
