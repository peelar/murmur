import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import { MAX_TAGS, normalizeTags } from "../src/tags.js";

const Candidates = Schema.Struct({
  tags: Schema.Array(Schema.String).check(Schema.isMaxLength(30)),
});

it.effect.prop(
  "yields at most MAX_TAGS unique lowercase slugs",
  { scenario: Arbitrary.schema(Candidates) },
  ({ scenario }) =>
    Effect.sync(() => {
      const normalized = normalizeTags(scenario.tags);

      expect(normalized.length).toBeLessThanOrEqual(MAX_TAGS);
      expect(new Set(normalized).size).toBe(normalized.length);

      for (const tag of normalized) {
        expect(tag).toMatch(/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u);
        expect(tag).toBe(tag.toLowerCase());
        expect(tag.length).toBeLessThanOrEqual(32);
      }
    })
);

it.effect.prop(
  "is stable when applied twice",
  { scenario: Arbitrary.schema(Candidates) },
  ({ scenario }) =>
    Effect.sync(() => {
      const once = normalizeTags(scenario.tags);

      expect(normalizeTags(once)).toEqual(once);
    })
);

it.effect("collapses punctuation and case into one slug per topic", () =>
  Effect.sync(() => {
    expect(
      normalizeTags(["Garden Plans", "garden  plans!", "  ", "Tomatoes"])
    ).toEqual(["garden-plans", "tomatoes"]);
  })
);
