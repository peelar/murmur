import { describe, expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { markOpened } from "../src/app/note-marks/note-marks.js";
import type { NoteMarks } from "../src/app/note-marks/note-marks.js";
import {
  filterNotes,
  groupByMonth,
  isNew,
  recordersOf,
} from "../src/app/timeline/timeline-view.js";
import { dayKey } from "../src/features/lib/time.js";
import { makeNote } from "./fixtures.js";

const Tag = Schema.Literals(["family", "kids", "walks"]);

const Owner = Schema.Literals(["alex", "sam", "none"]);

const Moment = Schema.Struct({
  owner: Owner,
  privately: Schema.Boolean,
  receivedLag: Schema.Int.check(
    Schema.isBetween({ maximum: 9_000_000_000, minimum: 0 })
  ),
  recordedAt: Schema.Int.check(
    Schema.isBetween({ maximum: 1_800_000_000_000, minimum: 1_700_000_000_000 })
  ),
  tags: Schema.Array(Tag).check(Schema.isMaxLength(3)),
});

const Moments = Schema.Array(Moment).check(Schema.isMaxLength(30));

const NAMES = { alex: "Alex", none: null, sam: "Sam" } as const;

const toNotes = (moments: typeof Moments.Type) =>
  moments
    .map((moment, index) =>
      makeNote(index, {
        ownerId: moment.owner === "none" ? null : moment.owner,
        ownerName: NAMES[moment.owner],
        receivedAt: moment.recordedAt + moment.receivedLag,
        recordedAt: moment.recordedAt,
        tags: [...new Set(moment.tags)],
        visibility: moment.privately ? "private" : "workspace",
      })
    )
    .toSorted((left, right) => right.receivedAt - left.receivedAt);

const NOW = 1_800_000_000_000;

describe("timeline grouping", () => {
  it.effect.prop(
    "every note lands once, under its own month and day, newest recording first",
    { moments: Moments },
    ({ moments }) =>
      Effect.sync(() => {
        const notes = toNotes(moments);
        const months = groupByMonth(notes, NOW);

        const placed = months.flatMap((month) =>
          month.days.flatMap((day) =>
            day.notes.map((note) => ({ day: day.key, month: month.key, note }))
          )
        );

        expect(placed.map(({ note }) => note.id).toSorted()).toEqual(
          notes.map((note) => note.id).toSorted()
        );

        for (const { day, month, note } of placed) {
          expect(dayKey(note.recordedAt)).toBe(day);
          expect(day.startsWith(month)).toBe(true);
        }

        const order = placed.map(({ note }) => note.recordedAt);

        expect(order).toEqual(order.toSorted((left, right) => right - left));
        expect(new Set(months.map((month) => month.key)).size).toBe(
          months.length
        );
        expect(
          new Set(months.flatMap((month) => month.days.map((day) => day.key)))
            .size
        ).toBe(months.reduce((count, month) => count + month.days.length, 0));
      })
  );

  it.effect("names a month of another year with its year", () =>
    Effect.sync(() => {
      const now = Date.UTC(2026, 11, 10, 12);

      const months = groupByMonth(
        [
          makeNote(1, { recordedAt: Date.UTC(2026, 11, 9, 12) }),
          makeNote(2, { recordedAt: Date.UTC(2025, 10, 3, 12) }),
        ],
        now
      );

      expect(months.map((month) => month.label)).toEqual([
        "December",
        "November 2025",
      ]);
      expect(months[0]?.days[0]?.day).toBe("9");
    })
  );
});

describe("timeline filters", () => {
  it.effect.prop(
    "a filtered timeline holds exactly the notes that match every filter",
    {
      by: Schema.UndefinedOr(Schema.Literals(["alex", "sam"])),
      moments: Moments,
      show: Schema.Literals(["all", "private", "shared"]),
      tags: Schema.Array(Tag).check(Schema.isMaxLength(2)),
    },
    ({ by, moments, show, tags }) =>
      Effect.sync(() => {
        const notes = toNotes(moments);

        const kept = new Set(
          filterNotes(notes, { by, show, tags }).map((note) => note.id)
        );

        for (const note of notes) {
          const matches =
            (show === "all" ||
              (show === "private") === (note.visibility === "private")) &&
            (by === undefined || note.ownerId === by) &&
            tags.every((tag) => note.tags.includes(tag));

          expect(kept.has(note.id)).toBe(matches);
        }
      })
  );

  it.effect("offers each person who recorded a loaded note once, by name", () =>
    Effect.sync(() => {
      const notes = toNotes([
        {
          owner: "sam",
          privately: false,
          receivedLag: 0,
          recordedAt: 1_700_000_000_000,
          tags: [],
        },
        {
          owner: "alex",
          privately: true,
          receivedLag: 0,
          recordedAt: 1_700_000_100_000,
          tags: [],
        },
        {
          owner: "sam",
          privately: false,
          receivedLag: 0,
          recordedAt: 1_700_000_200_000,
          tags: [],
        },
        {
          owner: "none",
          privately: false,
          receivedLag: 0,
          recordedAt: 1_700_000_300_000,
          tags: [],
        },
      ]);

      expect(recordersOf(notes)).toEqual([
        { id: "alex", name: "Alex" },
        { id: "sam", name: "Sam" },
      ]);
    })
  );
});

describe("the new mark", () => {
  it.effect(
    "marks notes that arrived after the first visit until they are opened",
    () =>
      Effect.sync(() => {
        const before = makeNote(1, { receivedAt: 900, recordedAt: 900 });
        const after = makeNote(2, { receivedAt: 1100, recordedAt: 1100 });
        const marks = { opened: [], since: 1000 };

        expect([isNew(before, marks), isNew(after, marks)]).toEqual([
          false,
          true,
        ]);
        expect(isNew(after, markOpened(marks, after.id))).toBe(false);
        expect(isNew(after)).toBe(false);
      })
  );

  it.effect.prop(
    "opening keeps a bounded list that always holds the latest note",
    { ids: Schema.Array(Schema.String).check(Schema.isMaxLength(700)) },
    ({ ids }) =>
      Effect.sync(() => {
        let marks: NoteMarks = { opened: [], since: 0 };

        for (const id of ids) {
          marks = markOpened(marks, id);
        }

        expect(marks.opened.length).toBeLessThanOrEqual(500);
        expect(new Set(marks.opened).size).toBe(marks.opened.length);

        if (ids.length > 0) {
          expect(marks.opened).toContain(ids.at(-1));
        }
      })
  );
});
