import { Transcriber, TranscriptionFailed } from "@fonoteka/core";
import type { Dictionary } from "@fonoteka/core";
import type { Redacted } from "effect";
import { Data, Effect, Layer, Option, Schema, SchemaGetter } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientError, HttpClientResponse } from "effect/http";

export const LanguageSchema = Schema.Trim.check(
  Schema.isPattern(/^[a-z]{2}$/u, {
    message:
      "Expected two-letter language codes separated by commas, such as en,pl",
  })
);

export const LanguagesSchema = Schema.Array(LanguageSchema).check(
  Schema.makeFilter((languages) =>
    new Set(languages).size === languages.length
      ? undefined
      : "Languages must be distinct two-letter codes"
  )
);

export const LanguagesFromStringSchema = Schema.String.pipe(
  Schema.decodeTo(LanguagesSchema, {
    decode: SchemaGetter.split(),
    encode: SchemaGetter.transform((languages) => languages.join(",")),
  })
);

export const DictionaryFieldSchema = Schema.Literals(["keyterms", "prompt"]);

export type DictionaryField = typeof DictionaryFieldSchema.Type;

export interface OpenAiTranscriberOptions {
  readonly apiKey: Redacted.Redacted | undefined;
  readonly baseUrl: string;
  readonly dictionaryField?: DictionaryField | undefined;
  readonly languages?: readonly string[] | undefined;
  readonly model: string;
  readonly vadFilter?: boolean | undefined;
}

const TranscriptionBody = Schema.Struct({
  language: Schema.optional(Schema.String),
  text: Schema.String,
});

const ScoredBody = Schema.Struct({
  segments: Schema.optional(
    Schema.Array(
      Schema.Struct({
        avg_logprob: Schema.optional(Schema.Finite),
        end: Schema.Finite,
        start: Schema.Finite,
      })
    )
  ),
  text: Schema.String,
});

const REQUEST_TIMEOUT = "3 minutes";

class KeytermsRefused extends Data.TaggedError("KeytermsRefused")<{
  readonly detail: string;
  readonly status: number;
}> {
  override get message(): string {
    return `The speech provider answered ${String(this.status)} to a request with the dictionary: ${this.detail}`;
  }
}

const failed = <E extends { readonly message: string }>(cause: E) =>
  Schema.is(TranscriptionFailed)(cause) || cause instanceof KeytermsRefused
    ? cause
    : new TranscriptionFailed({ reason: cause.message });

const MAX_PROVIDER_DETAIL = 300;

const ProviderErrorSchema = Schema.Struct({
  error: Schema.Struct({ message: Schema.String }),
});

const providerDetail = (body: string) =>
  Schema.decodeUnknownOption(Schema.fromJsonString(ProviderErrorSchema))(
    body
  ).pipe(
    Option.map(({ error }) => error.message),
    Option.getOrElse(() => body.trim()),
    (detail) => detail.slice(0, MAX_PROVIDER_DETAIL)
  );

const refused = (
  response: HttpClientResponse.HttpClientResponse,
  sentDictionary: boolean
) =>
  response.text.pipe(
    Effect.orElseSucceed(() => ""),
    Effect.flatMap(
      (body): Effect.Effect<never, KeytermsRefused | TranscriptionFailed> =>
        sentDictionary && response.status >= 400 && response.status < 500
          ? Effect.fail(
              new KeytermsRefused({
                detail: providerDetail(body),
                status: response.status,
              })
            )
          : Effect.fail(
              new TranscriptionFailed({
                reason: `The speech provider answered ${String(response.status)}: ${providerDetail(body)}`,
              })
            )
    )
  );

const MISSING_CONFIDENCE =
  "The speech provider did not return a confidence for each segment, so Fonoteka cannot choose between languages. Set FONOTEKA_TRANSCRIBER_LANGUAGES to one language, or leave it unset.";

const fit = (body: typeof ScoredBody.Type) => {
  const segments = body.segments ?? [];

  if (segments.length === 0) {
    return Effect.succeed(Number.NEGATIVE_INFINITY);
  }

  const weighted = segments.map((segment) => ({
    logprob: segment.avg_logprob,
    seconds: Math.max(segment.end - segment.start, 1e-6),
  }));

  if (weighted.some((segment) => segment.logprob === undefined)) {
    return Effect.fail(new TranscriptionFailed({ reason: MISSING_CONFIDENCE }));
  }

  const total = weighted.reduce((sum, segment) => sum + segment.seconds, 0);

  return Effect.succeed(
    weighted.reduce(
      (sum, segment) => sum + (segment.logprob ?? 0) * segment.seconds,
      0
    ) / total
  );
};

export const openAiTranscriberLayer = (options: OpenAiTranscriberOptions) =>
  Layer.effect(
    Transcriber,
    Effect.gen(function* makeOpenAiTranscriber() {
      const client = yield* HttpClient.HttpClient;
      const endpoint = `${options.baseUrl.replace(/\/+$/u, "")}/audio/transcriptions`;

      const languages = yield* Schema.decodeEffect(LanguagesSchema)(
        options.languages ?? []
      );

      const dictionaryFields = (
        dictionary: Dictionary
      ): Readonly<Record<string, string | readonly string[]>> =>
        options.dictionaryField === "keyterms"
          ? { "keyterms[]": dictionary }
          : { prompt: `${dictionary.join(", ")}.` };

      const send = (
        audio: Uint8Array,
        contentType: string,
        dictionary: Dictionary,
        language: string | undefined,
        responseFormat: "json" | "verbose_json"
      ) => {
        const file = new File([new Uint8Array(audio)], "note.wav", {
          type: contentType,
        });

        const fields = {
          file,
          model: options.model,
          response_format: responseFormat,
        };

        const filtered =
          options.vadFilter === undefined
            ? fields
            : { ...fields, vad_filter: String(options.vadFilter) };

        const biased =
          dictionary.length === 0
            ? filtered
            : { ...filtered, ...dictionaryFields(dictionary) };

        return client
          .execute(
            HttpClientRequest.post(endpoint).pipe(
              options.apiKey === undefined
                ? (self) => self
                : HttpClientRequest.bearerToken(options.apiKey),
              HttpClientRequest.bodyFormDataRecord(
                language === undefined ? biased : { ...biased, language }
              )
            )
          )
          .pipe(
            Effect.flatMap(
              (
                response
              ): Effect.Effect<
                unknown,
                | HttpClientError.HttpClientError
                | KeytermsRefused
                | TranscriptionFailed
              > =>
                response.status >= 200 && response.status < 300
                  ? response.json
                  : refused(response, dictionary.length > 0)
            ),
            Effect.timeout(REQUEST_TIMEOUT),
            Effect.mapError(failed)
          );
      };

      const single = Effect.fn("Transcriber.single")(function* single(
        audio: Uint8Array,
        contentType: string,
        dictionary: Dictionary,
        language?: string
      ) {
        const body = yield* send(
          audio,
          contentType,
          dictionary,
          language,
          "json"
        ).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(TranscriptionBody)),
          Effect.mapError(failed)
        );

        return {
          language: body.language ?? language ?? null,
          model: options.model,
          text: body.text.trim(),
        };
      });

      const candidate = Effect.fn("Transcriber.candidate")(function* candidate(
        audio: Uint8Array,
        contentType: string,
        dictionary: Dictionary,
        language: string
      ) {
        const body = yield* send(
          audio,
          contentType,
          dictionary,
          language,
          "verbose_json"
        ).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(ScoredBody)),
          Effect.mapError(failed)
        );

        return {
          language,
          model: options.model,
          score: yield* fit(body),
          text: body.text.trim(),
        };
      });

      const attempt = Effect.fn("Transcriber.attempt")(function* attempt(
        audio: Uint8Array,
        contentType: string,
        dictionary: Dictionary
      ) {
        const [only, ...others] = languages;

        if (only === undefined) {
          return yield* single(audio, contentType, dictionary);
        }

        if (others.length === 0) {
          return yield* single(audio, contentType, dictionary, only);
        }

        let best = yield* candidate(audio, contentType, dictionary, only);

        for (const language of others) {
          const next = yield* candidate(
            audio,
            contentType,
            dictionary,
            language
          );

          if (next.score > best.score) {
            best = next;
          }
        }

        return {
          language: best.language,
          model: best.model,
          text: best.text,
        };
      });

      const transcribe = (
        audio: Uint8Array,
        contentType: string,
        dictionary: Dictionary
      ) =>
        attempt(audio, contentType, dictionary).pipe(
          Effect.catchTag("KeytermsRefused", (refusal) =>
            Effect.logWarning(
              `${refusal.message}. Transcribing without the dictionary; choose a transcription model that accepts it, or change FONOTEKA_TRANSCRIBER_DICTIONARY.`
            ).pipe(
              Effect.andThen(attempt(audio, contentType, [])),
              Effect.catchTag("KeytermsRefused", (again) =>
                Effect.fail(new TranscriptionFailed({ reason: again.message }))
              )
            )
          )
        );

      return Transcriber.of({ enabled: true, transcribe });
    })
  );
