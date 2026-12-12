import { expect, it } from "@effect/vitest";
import { Corrector } from "@fonoteka/core";
import { Effect, Layer, Predicate, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { openAiCorrectorLayer } from "../src/index.js";

const completion = (content: string) =>
  JSON.stringify({ choices: [{ message: { content } }] });

const asked: unknown[] = [];

const correctorFor = (status: number, body: string) =>
  openAiCorrectorLayer({
    apiKey: Redacted.make("sk-test"),
    baseUrl: "https://llm.test/v1/",
    model: "fixer-test",
  }).pipe(
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          Effect.sync(() => {
            asked.push(
              Predicate.isTagged(request.body, "Uint8Array")
                ? JSON.parse(new TextDecoder().decode(request.body.body))
                : null
            );

            return HttpClientResponse.fromWeb(
              request,
              new Response(body, {
                headers: { "content-type": "application/json" },
                status,
              })
            );
          })
        )
      )
    )
  );

it.effect(
  "sends the transcript and dictionary as data and returns the text",
  () =>
    Effect.gen(function* corrects() {
      const corrector = yield* Corrector;
      const result = yield* corrector.correct("Nie pamiętał bezry.", ["Ezra"]);

      expect(result).toEqual({
        model: "fixer-test",
        text: "Nie pamiętał Ezry.",
      });
      expect(corrector.model).toBe("fixer-test");
      expect(JSON.stringify(asked.at(-1))).toContain(
        JSON.stringify(
          JSON.stringify({
            dictionary: ["Ezra"],
            transcript: "Nie pamiętał bezry.",
          })
        ).slice(1, -1)
      );
    }).pipe(
      Effect.provide(
        correctorFor(
          200,
          completion(JSON.stringify({ text: "Nie pamiętał Ezry." }))
        )
      )
    )
);

for (const [status, body] of [
  [500, "{}"],
  [200, completion("not json")],
  [200, completion(JSON.stringify({ wrong: true }))],
] as const) {
  it.effect(
    `names the failure for status ${String(status)} and body ${body.slice(0, 20)}`,
    () =>
      Effect.gen(function* fails() {
        const corrector = yield* Corrector;

        const failure = yield* corrector
          .correct("Nie pamiętał bezry.", ["Ezra"])
          .pipe(Effect.flip);

        expect(failure._tag).toBe("CorrectionFailed");
      }).pipe(Effect.provide(correctorFor(status, body)))
  );
}
