import { Context, Effect, Layer } from "effect";

import { SummarizationFailed } from "./summarization-failed.js";

export interface NoteSummary {
  readonly model: string;
  readonly summary: string;
  readonly title: string;
}

export class Summarizer extends Context.Service<
  Summarizer,
  {
    readonly summarize: (
      transcript: string
    ) => Effect.Effect<NoteSummary, SummarizationFailed>;
    readonly enabled: boolean;
  }
>()("@murmur/core/Summarizer") {
  static readonly disabledLayer = Layer.succeed(this, {
    enabled: false,
    summarize: () =>
      Effect.fail(
        new SummarizationFailed({
          reason:
            "Enable MURMUR_SUMMARIZER_ENABLED and set MURMUR_SUMMARIZER_API_KEY.",
        })
      ),
  });
}
