import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import { normalizeTags } from "../src/tags.js";
import {
  MAX_TAXONOMY_TAGS,
  planTaxonomy,
  TagListSchema,
  ToneSchema,
  TONES,
} from "../src/taxonomy.js";
import type { TaxonomyEntry } from "../src/taxonomy.js";

const Name = Schema.Literals([
  "Family",
  "Walks",
  "Home",
  "Kids",
  "Work",
  "Ideas",
  "Travel",
  "Health",
  "Food",
  "Music",
]);

const Scenario = Schema.Struct({
  existing: Schema.Array(Schema.Struct({ name: Name, tone: ToneSchema })).check(
    Schema.isMaxLength(10)
  ),
  submitted: Schema.Array(Name).check(Schema.isMaxLength(10)),
});

const slugOf = (name: string) => normalizeTags([name]).at(0) ?? "";

const entriesFrom = (existing: (typeof Scenario.Type)["existing"]) => {
  const seen = new Set<string>();

  return existing.flatMap(({ name, tone }): readonly TaxonomyEntry[] => {
    if (seen.has(name)) {
      return [];
    }

    seen.add(name);

    return [{ description: "before", name, tag: slugOf(name), tone }];
  });
};

const definitionsFrom = (submitted: (typeof Scenario.Type)["submitted"]) =>
  [...new Set(submitted)].map((name) => ({ description: "after", name }));

it.effect.prop(
  "keeps the submitted order, and gives every kept tag the colour it had",
  { scenario: Arbitrary.schema(Scenario) },
  ({ scenario }) =>
    Effect.sync(() => {
      const existing = entriesFrom(scenario.existing);
      const submitted = definitionsFrom(scenario.submitted);
      const planned = planTaxonomy(existing, submitted);
      const before = new Map(existing.map((entry) => [entry.tag, entry.tone]));

      expect(planned.map((entry) => entry.name)).toEqual(
        submitted.map((definition) => definition.name)
      );
      expect(planned.map((entry) => entry.tag)).toEqual(
        submitted.map((definition) => slugOf(definition.name))
      );

      for (const entry of planned) {
        const had = before.get(entry.tag);

        if (had !== undefined) {
          expect(entry.tone).toBe(had);
        }
      }
    })
);

it.effect.prop(
  "gives new tags colours nobody kept is using, while any are left",
  { scenario: Arbitrary.schema(Scenario) },
  ({ scenario }) =>
    Effect.sync(() => {
      const existing = entriesFrom(scenario.existing);
      const submitted = definitionsFrom(scenario.submitted);
      const planned = planTaxonomy(existing, submitted);
      const known = new Set(existing.map((entry) => entry.tag));
      const kept = planned.filter((entry) => known.has(entry.tag));
      const added = planned.filter((entry) => !known.has(entry.tag));
      const keptTones = new Set(kept.map((entry) => entry.tone));
      const free = TONES.filter((tone) => !keptTones.has(tone));

      const addedTones = added.map((entry) => entry.tone);

      for (const tone of addedTones.slice(0, free.length)) {
        expect(keptTones.has(tone)).toBe(false);
      }

      expect(new Set(addedTones.slice(0, free.length)).size).toBe(
        Math.min(added.length, free.length)
      );
    })
);

it.effect.prop(
  "saving the same list again changes nothing",
  { scenario: Arbitrary.schema(Scenario) },
  ({ scenario }) =>
    Effect.sync(() => {
      const submitted = definitionsFrom(scenario.submitted);
      const once = planTaxonomy(entriesFrom(scenario.existing), submitted);

      expect(planTaxonomy(once, submitted)).toEqual(once);
    })
);

it.effect("hands out the eight colours in turn before repeating any", () =>
  Effect.sync(() => {
    const names = Array.from({ length: 10 }, (_, index) => `Tag ${index}`);

    const planned = planTaxonomy(
      [],
      names.map((name) => ({ description: "d", name }))
    );

    expect(planned.slice(0, 8).map((entry) => entry.tone)).toEqual([...TONES]);
    expect(planned).toHaveLength(10);
  })
);

const decode = Schema.decodeUnknownEffect(TagListSchema);

it.effect("trims names and descriptions, and accepts an empty list", () =>
  Effect.gen(function* acceptsTidyInput() {
    expect(yield* decode([])).toEqual([]);
    expect(
      yield* decode([{ description: "  Parents  ", name: "  Family " }])
    ).toEqual([{ description: "Parents", name: "Family" }]);
  })
);

for (const [label, input] of [
  ["a blank name", [{ description: "d", name: "   " }]],
  ["a blank description", [{ description: " ", name: "Family" }]],
  ["a name with no letters or digits", [{ description: "d", name: "!!!" }]],
  [
    "names that collapse to the same tag",
    [
      { description: "a", name: "Family" },
      { description: "b", name: "family!" },
    ],
  ],
  ["a name over 32 characters", [{ description: "d", name: "x".repeat(33) }]],
  [
    "a description over 280 characters",
    [{ description: "x".repeat(281), name: "Family" }],
  ],
] as const) {
  it.effect(`refuses ${label}`, () =>
    Effect.gen(function* refuses() {
      expect((yield* decode(input).pipe(Effect.flip))._tag).toBe("SchemaError");
    })
  );
}

it.effect("refuses more tags than the limit", () =>
  Effect.gen(function* refusesTooMany() {
    const tags = Array.from({ length: MAX_TAXONOMY_TAGS + 1 }, (_, index) => ({
      description: "d",
      name: `Tag ${index}`,
    }));

    expect((yield* decode(tags).pipe(Effect.flip))._tag).toBe("SchemaError");
    expect(yield* decode(tags.slice(0, MAX_TAXONOMY_TAGS))).toHaveLength(
      MAX_TAXONOMY_TAGS
    );
  })
);
