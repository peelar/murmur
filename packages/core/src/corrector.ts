import { Context, Effect, Layer } from "effect";

import { CorrectionFailed } from "./correction-failed.js";
import type { Dictionary } from "./dictionary.js";

export interface Correction {
  readonly model: string;
  readonly text: string;
}

export class Corrector extends Context.Service<
  Corrector,
  {
    readonly correct: (
      transcript: string,
      dictionary: Dictionary
    ) => Effect.Effect<Correction, CorrectionFailed>;
    readonly model: string | null;
  }
>()("@fonoteka/core/Corrector") {
  static readonly disabledLayer = Layer.succeed(this, {
    correct: () =>
      Effect.fail(
        new CorrectionFailed({
          reason: "Set FONOTEKA_CORRECTOR_API_KEY to correct transcripts.",
        })
      ),
    model: null,
  });
}
