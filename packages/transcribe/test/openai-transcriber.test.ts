import { expect, it } from "@effect/vitest";
import { Transcriber } from "@murmur/core";
import { Effect, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { openAiTranscriberLayer } from "../src/index.js";

const seen = new Map<string, string>();

const respondingWith = (status: number, body: string) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) => {
      seen.set("authorization", request.headers.authorization ?? "");
      seen.set("url", request.url);

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(body, {
            headers: { "content-type": "application/json" },
            status,
          })
        )
      );
    })
  );

const transcriberFor = (status: number, body: string) =>
  openAiTranscriberLayer({
    apiKey: Redacted.make("sk-test"),
    baseUrl: "https://stt.test/v1/",
    model: "whisper-test",
  }).pipe(Layer.provide(respondingWith(status, body)));

const audio = Uint8Array.from([1, 2, 3]);

it.effect("returns the trimmed transcript with its model and language", () =>
  Effect.gen(function* transcribes() {
    const transcriber = yield* Transcriber;
    const result = yield* transcriber.transcribe(audio, "audio/wav");

    expect(result).toEqual({
      language: "en",
      model: "whisper-test",
      text: "buy oat milk",
    });
    expect(seen.get("url")).toBe("https://stt.test/v1/audio/transcriptions");
    expect(seen.get("authorization")).toBe("Bearer sk-test");
  }).pipe(
    Effect.provide(
      transcriberFor(
        200,
        JSON.stringify({ language: "en", text: " buy oat milk \n" })
      )
    )
  )
);

it.effect(
  "names the failure when the provider answers with an error status",
  () =>
    Effect.gen(function* refusesBadStatus() {
      const transcriber = yield* Transcriber;

      const failure = yield* transcriber
        .transcribe(audio, "audio/wav")
        .pipe(Effect.flip);

      expect(failure._tag).toBe("TranscriptionFailed");
    }).pipe(Effect.provide(transcriberFor(429, '{"error":"rate limited"}')))
);

it.effect("names the failure when the body is not a transcript", () =>
  Effect.gen(function* refusesBadBody() {
    const transcriber = yield* Transcriber;

    const failure = yield* transcriber
      .transcribe(audio, "audio/wav")
      .pipe(Effect.flip);

    expect(failure._tag).toBe("TranscriptionFailed");
  }).pipe(Effect.provide(transcriberFor(200, '{"unexpected":true}')))
);
