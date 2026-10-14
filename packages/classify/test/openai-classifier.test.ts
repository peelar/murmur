import { expect, it } from "@effect/vitest";
import { Classifier } from "@murmur/core";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { openAiClassifierLayer } from "../src/index.js";

const respondingWith = (status: number, body: string) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(body, {
            headers: { "content-type": "application/json" },
            status,
          })
        )
      )
    )
  );

const classifierFor = (status: number, body: string) =>
  openAiClassifierLayer({
    apiKey: undefined,
    baseUrl: "http://localhost:11434/v1",
    model: "llama-test",
  }).pipe(Layer.provide(respondingWith(status, body)));

const completion = (content: string) =>
  JSON.stringify({ choices: [{ message: { content } }] });

it.effect("decodes the verdict inside the completion", () =>
  Effect.gen(function* classifies() {
    const classifier = yield* Classifier;
    const result = yield* classifier.classify("plant tomatoes by the fence");

    expect(result).toEqual({
      model: "llama-test",
      summary: "Where to plant tomatoes.",
      tags: ["garden", "Tomatoes"],
      title: "Tomato planting",
    });
  }).pipe(
    Effect.provide(
      classifierFor(
        200,
        completion(
          JSON.stringify({
            summary: " Where to plant tomatoes. ",
            tags: ["garden", "Tomatoes"],
            title: "Tomato planting ",
          })
        )
      )
    )
  )
);

it.effect("names the failure when the model replies with prose", () =>
  Effect.gen(function* refusesProse() {
    const classifier = yield* Classifier;
    const failure = yield* classifier.classify("anything").pipe(Effect.flip);

    expect(failure._tag).toBe("ClassificationFailed");
  }).pipe(Effect.provide(classifierFor(200, completion("Sure! Here you go."))))
);

it.effect("names the failure on an error status", () =>
  Effect.gen(function* refusesStatus() {
    const classifier = yield* Classifier;
    const failure = yield* classifier.classify("anything").pipe(Effect.flip);

    expect(failure._tag).toBe("ClassificationFailed");
  }).pipe(Effect.provide(classifierFor(500, "{}")))
);
