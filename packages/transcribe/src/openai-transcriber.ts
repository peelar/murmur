import { Transcriber, TranscriptionFailed } from "@murmur/core";
import type { Redacted } from "effect";
import { Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

export const LanguageSchema = Schema.Trim.check(
  Schema.isPattern(/^[a-z]{2}$/u)
);

export const LanguagesSchema = Schema.Array(LanguageSchema).check(
  Schema.makeFilter((languages) =>
    new Set(languages).size === languages.length
      ? undefined
      : "Languages must be distinct two-letter codes"
  )
);

export interface OpenAiTranscriberOptions {
  readonly apiKey: Redacted.Redacted | undefined;
  readonly baseUrl: string;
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

const failed = (cause: { readonly message: string }) =>
  new TranscriptionFailed({ reason: cause.message });

const MISSING_CONFIDENCE =
  "The speech provider did not return a confidence for each segment, so Murmur cannot choose between languages. Set MURMUR_TRANSCRIBER_LANGUAGES to one language, or leave it unset.";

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

      const send = (
        audio: Uint8Array,
        contentType: string,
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

        return client
          .execute(
            HttpClientRequest.post(endpoint).pipe(
              options.apiKey === undefined
                ? (self) => self
                : HttpClientRequest.bearerToken(options.apiKey),
              HttpClientRequest.bodyFormDataRecord(
                language === undefined ? filtered : { ...filtered, language }
              )
            )
          )
          .pipe(
            Effect.flatMap(HttpClientResponse.filterStatusOk),
            Effect.flatMap((response) => response.json),
            Effect.timeout(REQUEST_TIMEOUT),
            Effect.mapError(failed)
          );
      };

      const single = Effect.fn("Transcriber.single")(function* single(
        audio: Uint8Array,
        contentType: string,
        language?: string
      ) {
        const body = yield* send(audio, contentType, language, "json").pipe(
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
        language: string
      ) {
        const body = yield* send(
          audio,
          contentType,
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

      const transcribe = Effect.fn("Transcriber.transcribe")(
        function* transcribe(audio: Uint8Array, contentType: string) {
          const [only, ...others] = languages;

          if (only === undefined) {
            return yield* single(audio, contentType);
          }

          if (others.length === 0) {
            return yield* single(audio, contentType, only);
          }

          let best = yield* candidate(audio, contentType, only);

          for (const language of others) {
            const next = yield* candidate(audio, contentType, language);

            if (next.score > best.score) {
              best = next;
            }
          }

          return {
            language: best.language,
            model: best.model,
            text: best.text,
          };
        }
      );

      return Transcriber.of({ enabled: true, transcribe });
    })
  );
