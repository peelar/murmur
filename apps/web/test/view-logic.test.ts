import { describe, expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import type { TaxonomyEntry } from "../src/client/api.js";
import { computePeaks, resamplePeaks } from "../src/client/peaks.js";
import {
  filtersToParams,
  parseFilters,
} from "../src/features/field/filters.js";
import {
  firstSentence,
  headingOf,
  paragraphsOf,
} from "../src/features/lib/notes.js";
import { buildTags } from "../src/features/lib/tags.js";
import { durationLabel } from "../src/features/lib/time.js";
import { makeNote } from "./fixtures.js";

const Tag = Schema.Literals(["family", "kids", "walks", "garden", "work"]);

const Moment = Schema.Struct({
  recordedAt: Schema.Int.check(
    Schema.isBetween({ maximum: 1_800_000_000_000, minimum: 1_700_000_000_000 })
  ),
  tags: Schema.Array(Tag).check(Schema.isMaxLength(4)),
});

const Moments = Schema.Array(Moment).check(Schema.isMaxLength(25));

const toNotes = (moments: typeof Moments.Type) =>
  moments.map((moment, index) =>
    makeNote(index, {
      recordedAt: moment.recordedAt,
      tags: [...new Set(moment.tags)],
    })
  );

const words = (text: string) =>
  text.split(/\s+/u).filter((word) => word !== "");

describe("note headings", () => {
  it.effect.prop(
    "title from a transcript is its opening words, never longer than a line",
    { text: Schema.String.check(Schema.isMaxLength(400)) },
    ({ text }) =>
      Effect.sync(() => {
        const sentence = firstSentence(text);
        const flat = words(text).join(" ");

        expect(sentence.length).toBeLessThanOrEqual(81);
        expect(flat.startsWith(sentence.replace(/…$/u, ""))).toBe(true);
      })
  );

  it.effect(
    "prefers a generated title, then the transcript, then says it is a recording",
    () =>
      Effect.sync(() => {
        expect(
          headingOf(
            makeNote(1, {
              recordedAt: 0,
              title: "First steps",
              transcript: "She walked.",
            })
          ).title
        ).toBe("First steps");
        expect(
          headingOf(
            makeNote(2, {
              recordedAt: 0,
              title: "",
              transcript: "She walked! Then sat.",
            })
          ).title
        ).toBe("She walked!");
        expect(headingOf(makeNote(3, { recordedAt: 0 })).title).toBe(
          "Recording"
        );
      })
  );

  it.effect.prop(
    "paragraphs keep every word of the transcript in order",
    { text: Schema.String.check(Schema.isMaxLength(600)) },
    ({ text }) =>
      Effect.sync(() => {
        expect(words(paragraphsOf(text).join(" "))).toEqual(words(text));
      })
  );
});

describe("days and durations", () => {
  it.effect("reads durations like a clock", () =>
    Effect.sync(() => {
      expect(durationLabel(0)).toBe("0:00");
      expect(durationLabel(48_400)).toBe("0:48");
      expect(durationLabel(61_000)).toBe("1:01");
      expect(durationLabel(3_725_000)).toBe("1:02:05");
    })
  );
});

describe("tags", () => {
  const taxonomy: readonly TaxonomyEntry[] = [
    { description: "Our people", name: "Family", tag: "family", tone: "3" },
    { description: "The little ones", name: "Kids", tag: "kids", tone: "6" },
  ];

  it.effect.prop(
    "configured tags come first, in order, with the colour the server gave them and true counts",
    { moments: Arbitrary.schema(Moments) },
    ({ moments }) =>
      Effect.sync(() => {
        const notes = toNotes(moments);
        const tags = buildTags(notes, taxonomy);

        expect(tags.slice(0, 2).map((tag) => [tag.tag, tag.tone])).toEqual([
          ["family", "3"],
          ["kids", "6"],
        ]);

        for (const tag of tags) {
          expect(tag.count).toBe(
            notes.filter((note) => note.tags.includes(tag.tag)).length
          );
        }

        for (const tag of tags.slice(2)) {
          expect(tag.tone).toBe("none");
          expect(tag.count).toBeGreaterThan(0);
        }
      })
  );

  describe("waveform", () => {
    it.effect.prop(
      "peaks fill the requested bars, normalised to the loudest",
      {
        bars: Schema.Int.check(Schema.isBetween({ maximum: 64, minimum: 1 })),
        samples: Schema.Array(
          Schema.Finite.check(Schema.isBetween({ maximum: 1, minimum: -1 }))
        ).check(Schema.isMaxLength(500)),
      },
      ({ bars, samples }) =>
        Effect.sync(() => {
          const peaks = computePeaks(Float32Array.from(samples), bars);

          expect(peaks).toHaveLength(bars);
          expect(peaks.every((peak) => peak >= 0 && peak <= 1)).toBe(true);

          if (samples.some((sample) => Math.fround(sample) !== 0)) {
            expect(Math.max(...peaks)).toBeCloseTo(1);
          }

          expect(resamplePeaks(peaks, 7)).toHaveLength(7);
        })
    );
  });

  describe("filters", () => {
    const FilterInput = Schema.Struct({
      from: Schema.NullOr(
        Schema.Int.check(
          Schema.isBetween({ maximum: 1_800_000_000_000, minimum: 0 })
        )
      ),
      query: Schema.String.check(
        Schema.isMaxLength(40),
        Schema.makeFilter((text) =>
          /\p{Cs}/u.test(text) ? "Typed text has no lone surrogates" : undefined
        )
      ),
      tags: Schema.Array(Tag).check(Schema.isMaxLength(3)),
    });

    it.effect.prop(
      "survive the round trip through the address bar",
      { input: Arbitrary.schema(FilterInput) },
      ({ input }) =>
        Effect.sync(() => {
          const filters = {
            from: input.from,
            query: input.query.trim(),
            tags: [...new Set(input.tags)],
            to: input.from === null ? null : input.from + 1000,
          };

          expect(parseFilters(filtersToParams(filters))).toEqual(filters);
        })
    );
  });
});
