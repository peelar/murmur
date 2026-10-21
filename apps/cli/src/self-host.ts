import { localAudioArchiveLayer } from "@murmur/audio";
import {
  jevClassifierLayer,
  openAiClassifierLayer,
  TagThresholdSchema,
} from "@murmur/classify";
import type { JevClassifierOptions } from "@murmur/classify";
import {
  Classifier,
  ConfigService,
  CurrentWorkspace,
  NoteProcessor,
  ProcessingSteps,
  Transcriber,
  WorkspaceIdSchema,
} from "@murmur/core";
import type { WorkspaceId } from "@murmur/core";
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

const jevProvider = Config.String("MURMUR_JEV_URL").pipe(
  Config.option,
  Config.flatMap(
    Option.match({
      onNone: () => Config.succeed(Option.none<JevClassifierOptions>()),
      onSome: (baseUrl) =>
        Config.all({
          apiKey: Config.Redacted("MURMUR_JEV_API_KEY").pipe(
            Config.option,
            Config.map(Option.getOrUndefined)
          ),
          model: Config.String("MURMUR_JEV_MODEL").pipe(
            Config.withDefault("typesafe/jev-1.14")
          ),
          threshold: Config.schema(
            TagThresholdSchema,
            "MURMUR_JEV_THRESHOLD"
          ).pipe(Config.withDefault(0.5)),
        }).pipe(
          Config.map((configured) => Option.some({ ...configured, baseUrl }))
        ),
    })
  )
);

export class SelfHostConfig extends ConfigService.Service<SelfHostConfig>()(
  "@murmur/cli/SelfHostConfig",
  {
    classifier: provider("MURMUR_CLASSIFIER", "deepseek/deepseek-v4.1-flash"),
    directory: Config.String("MURMUR_DATA_DIR").pipe(
      Config.withDefault("./data")
    ),
    jev: jevProvider,
    transcriber: provider("MURMUR_TRANSCRIBER", "whisper-1"),
    transcriberLanguages: Config.Array(
      LanguageSchema,
      "MURMUR_TRANSCRIBER_LANGUAGES"
    ).pipe(Config.withDefault([])),
    workspace: Config.schema(WorkspaceIdSchema, "MURMUR_WORKSPACE").pipe(
      Config.withDefault(DEFAULT_WORKSPACE)
    ),
  }
) {}

export interface SelfHostOptions {
  readonly classifier?: Option.Option<ProviderOptions> | undefined;
  readonly directory: string;
  readonly jev?: Option.Option<JevClassifierOptions> | undefined;
  readonly transcriber?: Option.Option<ProviderOptions> | undefined;
  readonly transcriberLanguages?: readonly string[] | undefined;
  readonly workspace: WorkspaceId;
}

const transcriberLayerFor = (
  options: Option.Option<ProviderOptions>,
  languages: readonly string[]
) =>
  Option.match(options, {
    onNone: () => Transcriber.disabledLayer,
    onSome: (configured) =>
      openAiTranscriberLayer({ ...configured, languages }).pipe(
        Layer.provide(FetchHttpClient.layer)
      ),
  });

const classifierLayerFor = (options: Option.Option<ProviderOptions>) =>
  Option.match(options, {
    onNone: () => Classifier.disabledLayer,
    onSome: (configured) =>
      openAiClassifierLayer(configured).pipe(
        Layer.provide(FetchHttpClient.layer)
      ),
  });

export const selfHostLayer = (options: SelfHostOptions) => {
  const textClassifier = classifierLayerFor(
    options.classifier ?? Option.none()
  );

  const classifier = Option.match(options.jev ?? Option.none(), {
    onNone: () => textClassifier,
    onSome: (configured) =>
      jevClassifierLayer(configured).pipe(
        Layer.provide(textClassifier),
        Layer.provide(FetchHttpClient.layer)
      ),
  });

  const foundations = Layer.mergeAll(
    localVaultLayer({ directory: options.directory }),
    localAudioArchiveLayer({ directory: options.directory }),
    transcriberLayerFor(
      options.transcriber ?? Option.none(),
      options.transcriberLanguages ?? []
    ),
    classifier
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
