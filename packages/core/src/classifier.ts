import { Context, Effect, Layer } from "effect";

import { ClassificationFailed } from "./classification-failed.js";
import type { TaxonomyEntry } from "./taxonomy.js";

export interface TagClassification {
  readonly model: string;
  readonly tags: readonly string[];
}

export interface Classification extends TagClassification {
  readonly summary: string;
  readonly title: string;
}

export class Classifier extends Context.Service<
  Classifier,
  {
    readonly classify: (
      transcript: string,
      tags: readonly TaxonomyEntry[]
    ) => Effect.Effect<TagClassification, ClassificationFailed>;
    readonly enabled: boolean;
  }
>()("@murmur/core/Classifier") {
  static readonly disabledLayer = Layer.succeed(this, {
    classify: () =>
      Effect.fail(
        new ClassificationFailed({
          reason:
            "Tag classification is disabled. Set MURMUR_JEV_API_KEY and enable MURMUR_JEV_ENABLED.",
        })
      ),
    enabled: false,
  });
}
