import { expect, it } from "@effect/vitest";
import { Summarizer } from "@fonoteka/core";
import { Effect, Layer, Predicate, Redacted, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { openAiSummarizerLayer } from "../src/index.js";

const completion = (content: string) =>
  JSON.stringify({ choices: [{ message: { content } }] });

const summarizerFor = (status: number, body: string) =>
  openAiSummarizerLayer({
    apiKey: undefined,
    baseUrl: "http://localhost:11434/v1",
    model: "text-test",
  }).pipe(
    Layer.provide(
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
      )
    )
  );

it.effect(
  "returns text and provenance without promoting model-supplied tags",
  () =>
    Effect.gen(function* summarizes() {
      const summarizer = yield* Summarizer;
      const result = yield* summarizer.summarize("We visited grandma.");

      expect(result).toEqual({
        model: "text-test",
        summary: "A family visit.",
        title: "Visit grandma",
      });
    }).pipe(
      Effect.provide(
        summarizerFor(
          200,
          completion(
            JSON.stringify({
              summary: " A family visit. ",
              tags: ["invented"],
              title: " Visit grandma ",
            })
          )
        )
      )
    )
);

const RequestBody = Schema.Struct({
  messages: Schema.Array(
    Schema.Struct({ content: Schema.String, role: Schema.String })
  ),
  model: Schema.String,
  response_format: Schema.Struct({ type: Schema.String }),
});

it.effect(
  "asks only for title and summary, bounds the transcript, and authenticates",
  () =>
    Effect.gen(function* inspectRequest() {
      yield* (yield* Summarizer).summarize("A note. ".repeat(2000));
    }).pipe(
      Effect.provide(
        openAiSummarizerLayer({
          apiKey: Redacted.make("test-key"),
          baseUrl: "https://provider.test/v1/",
          model: "text-test",
        }).pipe(
          Layer.provide(
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make((request) =>
                Effect.gen(function* inspectRequest() {
                  expect(request.url).toBe(
                    "https://provider.test/v1/chat/completions"
                  );
                  expect(request.headers.authorization).toBe("Bearer test-key");
                  expect(Predicate.isTagged(request.body, "Uint8Array")).toBe(
                    true
                  );

                  if (Predicate.isTagged(request.body, "Uint8Array")) {
                    const body = yield* Schema.decodeEffect(
                      Schema.fromJsonString(RequestBody)
                    )(new TextDecoder().decode(request.body.body)).pipe(
                      Effect.orDie
                    );

                    expect(body.messages[0]?.content).toContain(
                      'only "title" and "summary"'
                    );
                    expect(body.messages[0]?.content).not.toContain("tags");
                    expect(body.messages[1]?.content).toHaveLength(12_000);
                    expect(body.model).toBe("text-test");
                    expect(body.response_format.type).toBe("json_object");
                  }

                  return HttpClientResponse.fromWeb(
                    request,
                    new Response(
                      completion(
                        JSON.stringify({
                          summary: "A short note.",
                          title: "A note",
                        })
                      )
                    )
                  );
                })
              )
            )
          )
        )
      )
    )
);

for (const content of [
  "Sure! Here you go.",
  '{"title":"Only a title"}',
  '{"title":5,"summary":"Wrong type"}',
]) {
  it.effect(`names malformed text output ${content}`, () =>
    Effect.gen(function* malformed() {
      const failure = yield* (yield* Summarizer)
        .summarize("a note")
        .pipe(Effect.flip);

      expect(failure._tag).toBe("SummarizationFailed");
    }).pipe(Effect.provide(summarizerFor(200, completion(content))))
  );
}

it.effect(
  "preserves an upstream status failure as a text generation error",
  () =>
    Effect.gen(function* badStatus() {
      const failure = yield* (yield* Summarizer)
        .summarize("a note")
        .pipe(Effect.flip);

      expect(failure._tag).toBe("SummarizationFailed");
    }).pipe(Effect.provide(summarizerFor(503, "{}")))
);
