import { Classifier, ClassificationFailed } from "@murmur/core";
import type { Redacted } from "effect";
import { Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

export interface OpenAiClassifierOptions {
  readonly apiKey: Redacted.Redacted | undefined;
  readonly baseUrl: string;
  readonly model: string;
}

const Verdict = Schema.Struct({
  summary: Schema.String,
  tags: Schema.Array(Schema.String),
  title: Schema.String,
});

const ChatBody = Schema.Struct({
  choices: Schema.NonEmptyArray(
    Schema.Struct({
      message: Schema.Struct({ content: Schema.fromJsonString(Verdict) }),
    })
  ),
});

const INSTRUCTIONS =
  'You file voice notes in a personal knowledge vault. Reply with one JSON object: {"title": a specific title of at most 60 characters, "summary": one or two plain sentences, "tags": 1 to 6 short lowercase topic words}. Use the language of the note.';

const MAX_TRANSCRIPT_CHARACTERS = 12_000;

const REQUEST_TIMEOUT = "2 minutes";

const failed = (cause: { readonly message: string }) =>
  new ClassificationFailed({ reason: cause.message });

export const openAiClassifierLayer = (options: OpenAiClassifierOptions) =>
  Layer.effect(
    Classifier,
    Effect.gen(function* makeOpenAiClassifier() {
      const client = yield* HttpClient.HttpClient;
      const endpoint = `${options.baseUrl.replace(/\/+$/u, "")}/chat/completions`;

      const classify = Effect.fn("Classifier.classify")(function* classify(
        transcript: string
      ) {
        const request = HttpClientRequest.post(endpoint).pipe(
          options.apiKey === undefined
            ? (self) => self
            : HttpClientRequest.bearerToken(options.apiKey),
          HttpClientRequest.bodyJsonUnsafe({
            messages: [
              { content: INSTRUCTIONS, role: "system" },
              {
                content: transcript.slice(0, MAX_TRANSCRIPT_CHARACTERS),
                role: "user",
              },
            ],
            model: options.model,
            response_format: { type: "json_object" },
            temperature: 0.2,
          })
        );

        const body = yield* client.execute(request).pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap((response) => response.json),
          Effect.flatMap(Schema.decodeUnknownEffect(ChatBody)),
          Effect.timeout(REQUEST_TIMEOUT),
          Effect.mapError(failed)
        );

        const [first] = body.choices;

        return {
          model: options.model,
          summary: first.message.content.summary.trim(),
          tags: first.message.content.tags,
          title: first.message.content.title.trim(),
        };
      });

      return Classifier.of({ classify, enabled: true });
    })
  );
