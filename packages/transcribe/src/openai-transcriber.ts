import { Transcriber, TranscriptionFailed } from "@murmur/core";
import type { Redacted } from "effect";
import { Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

export interface OpenAiTranscriberOptions {
  readonly apiKey: Redacted.Redacted | undefined;
  readonly baseUrl: string;
  readonly model: string;
}

const TranscriptionBody = Schema.Struct({
  language: Schema.optional(Schema.String),
  text: Schema.String,
});

const REQUEST_TIMEOUT = "3 minutes";

const failed = (cause: { readonly message: string }) =>
  new TranscriptionFailed({ reason: cause.message });

export const openAiTranscriberLayer = (options: OpenAiTranscriberOptions) =>
  Layer.effect(
    Transcriber,
    Effect.gen(function* makeOpenAiTranscriber() {
      const client = yield* HttpClient.HttpClient;
      const endpoint = `${options.baseUrl.replace(/\/+$/u, "")}/audio/transcriptions`;

      const transcribe = Effect.fn("Transcriber.transcribe")(
        function* transcribe(audio: Uint8Array, contentType: string) {
          const file = new File([new Uint8Array(audio)], "note.wav", {
            type: contentType,
          });

          const request = HttpClientRequest.post(endpoint).pipe(
            options.apiKey === undefined
              ? (self) => self
              : HttpClientRequest.bearerToken(options.apiKey),
            HttpClientRequest.bodyFormDataRecord({
              file,
              model: options.model,
              response_format: "json",
            })
          );

          const body = yield* client.execute(request).pipe(
            Effect.flatMap(HttpClientResponse.filterStatusOk),
            Effect.flatMap((response) => response.json),
            Effect.flatMap(Schema.decodeUnknownEffect(TranscriptionBody)),
            Effect.timeout(REQUEST_TIMEOUT),
            Effect.mapError(failed)
          );

          return {
            language: body.language ?? null,
            model: options.model,
            text: body.text.trim(),
          };
        }
      );

      return Transcriber.of({ enabled: true, transcribe });
    })
  );
