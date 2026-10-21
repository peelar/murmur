import { localAudioArchiveLayer } from "@murmur/audio";
import { jevClassifierLayer, TagThresholdSchema } from "@murmur/classify";
import type { JevClassifierOptions } from "@murmur/classify";
import {
  Classifier,
  ConfigService,
  CurrentWorkspace,
  NoteProcessor,
  ProcessingSteps,
  Summarizer,
  Transcriber,
  WorkspaceIdSchema,
} from "@murmur/core";
import type { WorkspaceId } from "@murmur/core";
import { openAiSummarizerLayer } from "@murmur/summarize";
import { LanguageSchema, openAiTranscriberLayer } from "@murmur/transcribe";
import { localVaultLayer } from "@murmur/vault";
import type { Redacted } from "effect";
import { Config, Effect, Layer, Option, Schema } from "effect";
import { FetchHttpClient } from "effect/http";

export const DEFAULT_WORKSPACE =
  Schema.decodeSync(WorkspaceIdSchema)("default");

export interface ProviderOptions {
  readonly apiKey: Redacted.Redacted | undefined;
  readonly baseUrl: string;
  readonly model: string;
}

const provider = (prefix: string, defaultModel: string) =>
  Config.all({
    apiKey: Config.Redacted(`${prefix}_API_KEY`).pipe(Config.option),
    baseUrl: Config.String(`${prefix}_URL`).pipe(Config.option),
    model: Config.String(`${prefix}_MODEL`).pipe(
      Config.withDefault(defaultModel)
    ),
  }).pipe(
    Config.map(({ apiKey, baseUrl, model }) =>
      baseUrl.pipe(
        Option.map((url): ProviderOptions => ({
          apiKey: Option.getOrUndefined(apiKey),
          baseUrl: url,
          model,
        }))
      )
    )
  );

const jevProvider = Config.Boolean("MURMUR_JEV_ENABLED").pipe(
  Config.withDefault(true),
  Config.flatMap((enabled) =>
    enabled
      ? Config.Redacted("MURMUR_JEV_API_KEY").pipe(
          Config.option,
          Config.flatMap(
            Option.match({
              onNone: () => Config.succeed(Option.none<JevClassifierOptions>()),
              onSome: (apiKey) =>
                Config.all({
                  baseUrl: Config.String("MURMUR_JEV_URL").pipe(
                    Config.withDefault("https://openrouter.ai/api/v1")
                  ),
                  model: Config.String("MURMUR_JEV_MODEL").pipe(
                    Config.withDefault("typesafe/jev-1.14")
                  ),
                  threshold: Config.schema(
                    TagThresholdSchema,
                    "MURMUR_JEV_THRESHOLD"
                  ).pipe(Config.withDefault(0.5)),
                }).pipe(
                  Config.map((configured) =>
                    Option.some({ ...configured, apiKey })
                  )
                ),
            })
          )
        )
      : Config.succeed(Option.none<JevClassifierOptions>())
  )
);

const summarizerProvider = Config.Boolean("MURMUR_SUMMARIZER_ENABLED").pipe(
  Config.withDefault(false),
  Config.flatMap((enabled) =>
    enabled
      ? Config.all({
          apiKey: Config.Redacted("MURMUR_SUMMARIZER_API_KEY"),
          baseUrl: Config.String("MURMUR_SUMMARIZER_URL").pipe(
            Config.withDefault("https://openrouter.ai/api/v1")
          ),
          model: Config.String("MURMUR_SUMMARIZER_MODEL").pipe(
            Config.withDefault("deepseek/deepseek-v4.1-flash")
          ),
        }).pipe(Config.map(Option.some))
      : Config.succeed(Option.none<ProviderOptions>())
  )
);

export class SelfHostConfig extends ConfigService.Service<SelfHostConfig>()(
  "@murmur/cli/SelfHostConfig",
  {
    directory: Config.String("MURMUR_DATA_DIR").pipe(
      Config.withDefault("./data")
    ),
    jev: jevProvider,
    summarizer: summarizerProvider,
    transcriber: provider("MURMUR_TRANSCRIBER", "whisper-1"),
    transcriberLanguages: Config.Array(
      LanguageSchema,
      "MURMUR_TRANSCRIBER_LANGUAGES"
    ).pipe(Config.withDefault([])),
    transcriberVadFilter: Config.Boolean("MURMUR_TRANSCRIBER_VAD_FILTER").pipe(
      Config.option,
      Config.map(Option.getOrUndefined)
    ),
    workspace: Config.schema(WorkspaceIdSchema, "MURMUR_WORKSPACE").pipe(
      Config.withDefault(DEFAULT_WORKSPACE)
    ),
  }
) {}

export interface SelfHostOptions {
  readonly summarizer?: Option.Option<ProviderOptions> | undefined;
  readonly directory: string;
  readonly jev?: Option.Option<JevClassifierOptions> | undefined;
  readonly transcriber?: Option.Option<ProviderOptions> | undefined;
  readonly transcriberLanguages?: readonly string[] | undefined;
  readonly transcriberVadFilter?: boolean | undefined;
  readonly workspace: WorkspaceId;
}

const transcriberLayerFor = (
  options: Option.Option<ProviderOptions>,
  languages: readonly string[],
  vadFilter: boolean | undefined
) =>
  Option.match(options, {
    onNone: () => Transcriber.disabledLayer,
    onSome: (configured) =>
      openAiTranscriberLayer({ ...configured, languages, vadFilter }).pipe(
        Layer.provide(FetchHttpClient.layer)
      ),
  });

const summarizerLayerFor = (options: Option.Option<ProviderOptions>) =>
  Option.match(options, {
    onNone: () => Summarizer.disabledLayer,
    onSome: (configured) =>
      openAiSummarizerLayer(configured).pipe(
        Layer.provide(FetchHttpClient.layer)
      ),
  });

export const selfHostLayer = (options: SelfHostOptions) => {
  const classifier = Option.match(options.jev ?? Option.none(), {
    onNone: () => Classifier.disabledLayer,
    onSome: (configured) =>
      jevClassifierLayer(configured).pipe(Layer.provide(FetchHttpClient.layer)),
  });

  const summarizer = summarizerLayerFor(options.summarizer ?? Option.none());

  const foundations = Layer.mergeAll(
    localVaultLayer({ directory: options.directory }),
    localAudioArchiveLayer({ directory: options.directory }),
    transcriberLayerFor(
      options.transcriber ?? Option.none(),
      options.transcriberLanguages ?? [],
      options.transcriberVadFilter
    ),
    classifier,
    summarizer
  );

  const processing = NoteProcessor.layer.pipe(
    Layer.provideMerge(ProcessingSteps.layer),
    Layer.provideMerge(foundations)
  );

  return Layer.merge(
    processing,
    Layer.succeed(CurrentWorkspace, { deviceId: null, id: options.workspace })
  );
};

export const selfHostFromConfig = Layer.unwrap(
  Effect.gen(function* readSelfHostConfig() {
    return selfHostLayer(yield* SelfHostConfig);
  })
).pipe(Layer.provide(SelfHostConfig.layer));
