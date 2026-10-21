import { describe, expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import type { TaxonomyEntry } from "../src/client/api.js";
import { computePeaks, resamplePeaks } from "../src/client/peaks.js";
import {
  applyFilters,
  filtersToParams,
  parseFilters,
} from "../src/features/field/filters.js";
import {
  firstSentence,
  headingOf,
  paragraphsOf,
  previewOf,
} from "../src/features/lib/notes.js";
import { layoutRiver, UNTAGGED, weekBins } from "../src/features/lib/river.js";
import { buildTags, relatedNotes } from "../src/features/lib/tags.js";
import { dayKey, durationLabel, groupByDay } from "../src/features/lib/time.js";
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
    "prefers the classifier's title, then the transcript, then says it is a recording",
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

  it.effect(
    "does not repeat the title in the preview when both come from the transcript",
    () =>
      Effect.sync(() => {
        const note = makeNote(4, {
          recordedAt: 0,
          transcript: "She walked today. All the way to the gate.",
        });

        expect(previewOf(note)).toBe("All the way to the gate.");
        expect(previewOf({ ...note, summary: "A first walk." })).toBe(
          "A first walk."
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
  it.effect.prop(
    "groups sorted notes into consecutive calendar days without losing any",
    { moments: Arbitrary.schema(Moments) },
    ({ moments }) =>
      Effect.sync(() => {
        const notes = toNotes(moments).toSorted(
          (left, right) => right.recordedAt - left.recordedAt
        );

        const groups = groupByDay(notes, 1_750_000_000_000);

        expect(groups.flatMap((group) => group.items)).toEqual(notes);
        expect(new Set(groups.map((group) => group.key)).size).toBe(
          groups.length
        );

        for (const group of groups) {
          for (const item of group.items) {
            expect(dayKey(item.recordedAt)).toBe(group.key);
          }
        }
      })
  );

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

  it.effect.prop(
    "related notes share a tag, exclude the note itself, and rank by tags in common",
    { moments: Arbitrary.schema(Moments) },
    ({ moments }) =>
      Effect.sync(() => {
        const notes = toNotes(moments);
        const [subject] = notes;

        if (subject === undefined) {
          return;
        }

        const related = relatedNotes(subject, notes, 5);

        expect(related.length).toBeLessThanOrEqual(5);

        for (const relation of related) {
          expect(relation.note.id).not.toBe(subject.id);
          expect(relation.shared.length).toBeGreaterThan(0);
          expect(
            relation.shared.every(
              (tag) =>
                subject.tags.includes(tag) && relation.note.tags.includes(tag)
            )
          ).toBe(true);
        }

        expect(related.map((relation) => relation.shared.length)).toEqual(
          related
            .map((relation) => relation.shared.length)
            .toSorted((left, right) => right - left)
        );
      })
  );
});

describe("timeline", () => {
  const lanes = ["family", "kids", "walks", UNTAGGED];

  it.effect.prop(
    "draws one dot per note and lane, joined by a stem only across a note's own lanes",
    { moments: Arbitrary.schema(Moments) },
    ({ moments }) =>
      Effect.sync(() => {
        const notes = toNotes(moments);
        const from = 1_700_000_000_000;
        const to = 1_800_000_000_000;

        const layout = layoutRiver({
          from,
          laneHeight: 20,
          lanes,
          notes,
          to,
          width: 600,
        });

        for (const note of notes) {
          const own = layout.dots.filter((dot) => dot.id === note.id);

          const expected =
            note.tags.length === 0
              ? [UNTAGGED]
              : note.tags.filter((tag) => lanes.includes(tag));

          expect(own.map((dot) => dot.lane).toSorted()).toEqual(
            expected.toSorted()
          );
          expect(new Set(own.map((dot) => dot.x)).size).toBeLessThanOrEqual(1);

          const stem = layout.stems.find(
            (candidate) => candidate.id === note.id
          );

          if (own.length > 1) {
            expect(stem?.top).toBe(Math.min(...own.map((dot) => dot.y)));
            expect(stem?.bottom).toBe(Math.max(...own.map((dot) => dot.y)));
          } else {
            expect(stem).toBeUndefined();
          }
        }

        const byTime = notes.toSorted(
          (left, right) => left.recordedAt - right.recordedAt
        );

        const xs = byTime.flatMap(
          (note) => layout.dots.find((dot) => dot.id === note.id)?.x ?? []
        );

        expect(xs).toEqual(xs.toSorted((left, right) => left - right));
      })
  );

  it.effect.prop(
    "week bins count every moment inside the range exactly once",
    { moments: Arbitrary.schema(Moments) },
    ({ moments }) =>
      Effect.sync(() => {
        const times = moments.map((moment) => moment.recordedAt);
        const from = 1_740_000_000_000;
        const to = 1_760_000_000_000;
        const bins = weekBins(times, from, to);

        expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(
          times.filter((time) => time >= from && time <= to).length
        );
      })
  );
});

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

  it.effect(
    "needs every selected tag, the date range, and a search match",
    () =>
      Effect.sync(() => {
        const notes = [
          makeNote(1, { recordedAt: 100, tags: ["family", "kids"] }),
          makeNote(2, { recordedAt: 200, tags: ["family"] }),
          makeNote(3, { recordedAt: 300, tags: ["family", "kids"] }),
        ];

        const matches = new Set(notes.map((note) => note.id));

        const selected = applyFilters(
          notes,
          { from: 150, query: "", tags: ["family", "kids"], to: 400 },
          matches
        );

        expect(selected.map((note) => note.recordedAt)).toEqual([300]);
        expect(
          applyFilters(
            notes,
            { from: null, query: "walk", tags: [], to: null },
            new Set([notes[1]?.id ?? ""])
          )
        ).toEqual([notes[1]]);
      })
  );
});
