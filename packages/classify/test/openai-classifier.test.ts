import { expect, it } from "@effect/vitest";
import { Classifier, MAX_TAGS, normalizeTags } from "@murmur/core";
import type { TaxonomyEntry } from "@murmur/core";
import { Effect, Layer, Predicate, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";
import { HttpClient, HttpClientResponse } from "effect/http";

import { openAiClassifierLayer } from "../src/index.js";

const tags: readonly TaxonomyEntry[] = [
  {
    description: "Mum, dad, grandparents",
    name: "Family",
    tag: "family",
    tone: "1",
  },
  {
    description: "Time outside together",
    name: "Walks",
    tag: "walks",
    tone: "2",
  },
  {
    description: "The house and the garden",
    name: "Home Garden",
    tag: "home-garden",
    tone: "3",
  },
];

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

const verdict = (chosen: readonly string[]) =>
  completion(
    JSON.stringify({
      summary: "A summary.",
      tags: chosen,
      title: "A title",
    })
  );

it.effect("decodes the verdict inside the completion", () =>
  Effect.gen(function* classifies() {
    const classifier = yield* Classifier;
    const result = yield* classifier.classify("we walked to grandma's", tags);

    expect(result).toEqual({
      model: "llama-test",
      summary: "Where we walked.",
      tags: ["family", "walks"],
      title: "Walk to grandma's",
    });
  }).pipe(
    Effect.provide(
      classifierFor(
        200,
        completion(
          JSON.stringify({
            summary: " Where we walked. ",
            tags: ["Family", "walks"],
            title: "Walk to grandma's ",
          })
        )
      )
    )
  )
);

it.effect(
  "sends every tag with its description and tells the model to stay in the list",
  () =>
    Effect.gen(function* sendsTags() {
      const classifier = yield* Classifier;
      yield* classifier.classify("a long walk in the garden", tags);
    }).pipe(
      Effect.provide(
        openAiClassifierLayer({
          apiKey: undefined,
          baseUrl: "http://localhost:11434/v1",
          model: "llama-test",
        }).pipe(
          Layer.provide(
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make((request) =>
                Effect.gen(function* inspect() {
                  expect(request.body._tag).toBe("Uint8Array");

                  if (Predicate.isTagged(request.body, "Uint8Array")) {
                    const body = yield* Schema.decodeEffect(
                      Schema.fromJsonString(
                        Schema.Struct({
                          messages: Schema.Array(
                            Schema.Struct({
                              content: Schema.String,
                              role: Schema.String,
                            })
                          ),
                        })
                      )
                    )(new TextDecoder().decode(request.body.body)).pipe(
                      Effect.orDie
                    );

                    const [system, user] = body.messages;

                    expect(system?.content).toContain(
                      "- Family: Mum, dad, grandparents"
                    );
                    expect(system?.content).toContain(
                      "- Walks: Time outside together"
                    );
                    expect(system?.content).toContain(
                      "- Home Garden: The house and the garden"
                    );
                    expect(system?.content).toContain("Never invent a tag");
                    expect(user?.content).toBe("a long walk in the garden");
                  }

                  return HttpClientResponse.fromWeb(
                    request,
                    new Response(verdict(["Walks"]), {
                      headers: { "content-type": "application/json" },
                    })
                  );
                })
              )
            )
          )
        )
      )
    )
);

const Candidates = Schema.Array(
  Schema.Union([
    Schema.Literals([
      "Family",
      "family",
      "FAMILY!",
      "walks",
      "Walks ",
      "Home Garden",
      "home-garden",
    ]),
    Schema.String,
  ])
).check(Schema.isMaxLength(40));

it.effect.prop(
  "keeps only configured tags, once each, in the order the model gave them",
  { chosen: Arbitrary.schema(Candidates) },
  ({ chosen }) =>
    Effect.gen(function* constrains() {
      const classifier = yield* Classifier;
      const result = yield* classifier.classify("anything", tags);
      const allowed = new Set(["family", "walks", "home-garden"]);

      expect(result.tags.length).toBeLessThanOrEqual(MAX_TAGS);
      expect(new Set(result.tags).size).toBe(result.tags.length);
      expect(result.tags.every((tag) => allowed.has(tag))).toBe(true);
      expect(result.tags).toEqual(
        normalizeTags(
          chosen
            .flatMap((tag) => normalizeTags([tag]))
            .filter((tag) => allowed.has(tag))
        )
      );
    }).pipe(Effect.provide(classifierFor(200, verdict(chosen))))
);

it.effect("returns no tags when the model invents only tags of its own", () =>
  Effect.gen(function* dropsInvented() {
    const classifier = yield* Classifier;

    const result = yield* classifier.classify(
      "plant tomatoes by the fence",
      tags
    );

    expect(result.tags).toEqual([]);
    expect(result.title).toBe("A title");
  }).pipe(
    Effect.provide(classifierFor(200, verdict(["tomatoes", "gardening"])))
  )
);

it.effect(
  "keeps a configured tag the model buries after many invented ones",
  () =>
    Effect.gen(function* findsBuriedTag() {
      const classifier = yield* Classifier;
      const result = yield* classifier.classify("anything", tags);

      expect(result.tags).toEqual(["walks"]);
    }).pipe(
      Effect.provide(
        classifierFor(
          200,
          verdict([
            ..."abcdefghijkl".split("").map((letter) => `invented ${letter}`),
            "Walks",
          ])
        )
      )
    )
);

it.effect("names the failure when the model replies with prose", () =>
  Effect.gen(function* refusesProse() {
    const classifier = yield* Classifier;

    const failure = yield* classifier
      .classify("anything", tags)
      .pipe(Effect.flip);

    expect(failure._tag).toBe("ClassificationFailed");
  }).pipe(Effect.provide(classifierFor(200, completion("Sure! Here you go."))))
);

it.effect("names the failure on an error status", () =>
  Effect.gen(function* refusesStatus() {
    const classifier = yield* Classifier;

    const failure = yield* classifier
      .classify("anything", tags)
      .pipe(Effect.flip);

    expect(failure._tag).toBe("ClassificationFailed");
  }).pipe(Effect.provide(classifierFor(500, "{}")))
);

it.effect(
  "uses the tags it is given on each call, not the ones it saw before",
  () =>
    Effect.gen(function* followsEachCall() {
      const classifier = yield* Classifier;

      const first = yield* classifier.classify("anything", tags.slice(0, 1));
      const second = yield* classifier.classify("anything", tags.slice(1));

      expect(first.tags).toEqual(["family"]);
      expect(second.tags).toEqual(["walks"]);
    }).pipe(Effect.provide(classifierFor(200, verdict(["Family", "Walks"]))))
);
