import { expect, it } from "@effect/vitest";
import { Classifier, normalizeTags } from "@murmur/core";
import type { TaxonomyEntry } from "@murmur/core";
import { Effect, Layer, Predicate, Redacted, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { jevClassifierLayer } from "../src/index.js";

const tags: readonly TaxonomyEntry[] = [
  {
    description: "Notes about my mother, father etc",
    name: "Family",
    tag: "family",
    tone: "1",
  },
  {
    description: "Projects and colleagues",
    name: "Work",
    tag: "work",
    tone: "2",
  },
  {
    description: "Trips and holidays",
    name: "Travel",
    tag: "travel",
    tone: "3",
  },
];

const manyTags: readonly TaxonomyEntry[] = Array.from(
  { length: 10 },
  (_, index) => ({
    description: `Subject ${index}`,
    name: `Topic ${index}`,
    tag: `topic-${index}`,
    tone: "1",
  })
);

const options = {
  apiKey: Redacted.make("test-secret"),
  baseUrl: "https://api.typesafe.ai/v1/",
  model: "jev-latest",
  threshold: 0.5,
};

const reply = (
  answers: Record<
    string,
    { readonly choice?: string; readonly noul?: number; readonly type: string }
  >
) => ({ answers, model: "jev-1.14.0" });

const answer = (noul: number) => ({ noul, type: "noul" });

const classifierFor = (
  body: {
    readonly model?: string;
    readonly answers?: Record<
      string,
      {
        readonly choice?: string;
        readonly noul?: number;
        readonly type: string;
      }
    >;
  },
  status = 200,
  text = Classifier.disabledLayer
) =>
  jevClassifierLayer(options).pipe(
    Layer.provide(text),
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          Effect.succeed(
            HttpClientResponse.fromWeb(request, Response.json(body, { status }))
          )
        )
      )
    )
  );

it.effect(
  "sends the full transcript and described tags to System One with bearer auth",
  () =>
    Effect.gen(function* sendsRequest() {
      const classifier = yield* Classifier;
      const transcript = "Visit my father. ".repeat(1000);
      const result = yield* classifier.classify(transcript, tags);
      expect(result.model).toBe("jev-tags-v1:jev-1.14.0");
      expect(normalizeTags(result.tags)).toEqual(["family", "travel"]);
      expect(result.title).toBe("");
      expect(result.summary).toBe("");
    }).pipe(
      Effect.provide(
        jevClassifierLayer(options).pipe(
          Layer.provide(Classifier.disabledLayer),
          Layer.provide(
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make((request) =>
                Effect.gen(function* inspectRequest() {
                  expect(request.url).toBe(
                    "https://api.typesafe.ai/v1/systemone"
                  );
                  expect(request.headers.authorization).toBe(
                    "Bearer test-secret"
                  );
                  expect(request.body._tag).toBe("Uint8Array");

                  if (Predicate.isTagged(request.body, "Uint8Array")) {
                    const body = yield* Schema.decodeEffect(
                      Schema.fromJsonString(Schema.Unknown)
                    )(new TextDecoder().decode(request.body.body)).pipe(
                      Effect.orDie
                    );

                    expect(body).toMatchObject({
                      model: "jev-latest",
                      questions: {
                        tag_0: {
                          instructions: {
                            description: "Notes about my mother, father etc",
                            tag: "Family",
                          },
                          type: "noul",
                        },
                        tag_1: {
                          instructions: {
                            description: "Projects and colleagues",
                            tag: "Work",
                          },
                          type: "noul",
                        },
                      },
                      state: "Visit my father. ".repeat(1000),
                    });
                  }

                  return HttpClientResponse.fromWeb(
                    request,
                    Response.json(
                      reply({
                        tag_0: answer(0.9),
                        tag_1: answer(0.1),
                        tag_2: answer(0.8),
                      })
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

it.effect(
  "keeps generated titles and summaries while replacing open-ended tags",
  () =>
    Effect.gen(function* combinesProviders() {
      const classifier = yield* Classifier;
      const result = yield* classifier.classify("visiting dad", tags);
      expect(result).toEqual({
        model: "text:chat-v2;jev-tags-v1:jev-1.14.0",
        summary: "A family visit.",
        tags: ["family"],
        title: "Visit dad",
      });
    }).pipe(
      Effect.provide(
        classifierFor(
          reply({ tag_0: answer(0.9), tag_1: answer(0.5), tag_2: answer(0) }),
          200,
          Layer.succeed(Classifier, {
            classify: () =>
              Effect.succeed({
                model: "chat-v2",
                summary: "A family visit.",
                tags: ["invented"],
                title: "Visit dad",
              }),
            enabled: true,
          })
        )
      )
    )
);

it.effect("allows no matches without inventing a tag", () =>
  Effect.gen(function* noMatches() {
    const classifier = yield* Classifier;
    expect((yield* classifier.classify("unrelated", tags)).tags).toEqual([]);
  }).pipe(
    Effect.provide(
      classifierFor(
        reply({ tag_0: answer(0), tag_1: answer(0.5), tag_2: answer(0.1) })
      )
    )
  )
);

for (const [name, body, status] of [
  ["missing answer", reply({ tag_0: answer(0.8) }), 200],
  ["out-of-range probability", reply({ tag_0: answer(1.1) }), 200],
  [
    "wrong answer type",
    reply({ tag_0: { choice: "Family", type: "choice" } }),
    200,
  ],
  ["missing model", { answers: { tag_0: answer(0.9) } }, 200],
  ["unauthorized", {}, 401],
  ["rate limited", {}, 429],
  ["provider failure", {}, 503],
] as const) {
  it.effect(
    `fails classification on ${name} rather than storing an empty result`,
    () =>
      Effect.gen(function* rejectsResponse() {
        const classifier = yield* Classifier;

        const failure = yield* classifier
          .classify("visiting dad", tags)
          .pipe(Effect.flip);

        expect(failure._tag).toBe("ClassificationFailed");
        expect(failure.reason).toContain("Jev");
      }).pipe(Effect.provide(classifierFor(body, status)))
  );
}

it.effect(
  "keeps the eight most likely matches when the taxonomy is larger",
  () =>
    Effect.gen(function* ranksMatches() {
      const classifier = yield* Classifier;
      const result = yield* classifier.classify("many topics", manyTags);
      expect(result.tags).toEqual([
        "topic-2",
        "topic-3",
        "topic-4",
        "topic-5",
        "topic-6",
        "topic-7",
        "topic-8",
        "topic-9",
      ]);
    }).pipe(
      Effect.provide(
        jevClassifierLayer(options).pipe(
          Layer.provide(Classifier.disabledLayer),
          Layer.provide(
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make((request) =>
                Effect.succeed(
                  HttpClientResponse.fromWeb(
                    request,
                    Response.json(
                      reply(
                        Object.fromEntries(
                          Array.from({ length: 10 }, (_, index) => [
                            `tag_${index}`,
                            answer(index < 2 ? 0.6 : 0.9),
                          ])
                        )
                      )
                    )
                  )
                )
              )
            )
          )
        )
      )
    )
);
