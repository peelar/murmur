import { Context, Effect, Layer } from "effect";

import { ClassificationFailed } from "./classification-failed.js";
import type { TaxonomyEntry } from "./taxonomy.js";

export interface Classification {
  readonly model: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly title: string;
}

export class Classifier extends Context.Service<
  Classifier,
  {
    readonly classify: (
      transcript: string
    ) => Effect.Effect<Classification, ClassificationFailed>;
    readonly enabled: boolean;
    readonly taxonomy: readonly TaxonomyEntry[];
  }
>()("@murmur/core/Classifier") {
  static readonly disabledLayer = Layer.succeed(this, {
    classify: () =>
      Effect.fail(
        new ClassificationFailed({
          reason:
            "No classifier is configured. Set MURMUR_CLASSIFIER_URL to an OpenAI-compatible endpoint.",
        })
      ),
    enabled: false,
    taxonomy: [],
  });
}
