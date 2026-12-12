import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";

import type { NoteMarks } from "../src/app/note-marks/note-marks.js";
import { familyNews, feedOf, replayOf } from "../src/app/timeline/feed.js";
import type { Note } from "../src/client/domain/note.js";
import { makeNote } from "./fixtures.js";

const dayIn = (timeZone: string) => {
  const format = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  });

  return (ms: number) => format.format(ms);
};

const utcDay = dayIn("UTC");

const warsawDay = dayIn("Europe/Warsaw");

const noon = (year: number, month: number, day: number) =>
  Date.UTC(year, month - 1, day, 12);

const SINCE = noon(2026, 12, 1);

const shared = (
  index: number,
  owner: string | null,
  recordedAt: number,
  patch: Partial<Note> = {}
) =>
  makeNote(index, {
    ownerId: owner,
    ownerName: owner,
    recordedAt,
    visibility: "workspace",
    ...patch,
  });

const idsOf = (notes: readonly Note[]) => notes.map((note) => note.id);

const pick = (notes: readonly Note[], now: number) =>
  replayOf(notes, now, utcDay)?.note.id;

describe("new from the family", () => {
  it.effect(
    "leaves out my own, private, opened, authorless and earlier notes",
    () =>
      Effect.sync(() => {
        const fromSam = shared(1, "sam", noon(2026, 12, 5));
        const mine = shared(2, "alex", noon(2026, 12, 6));

        const samPrivate = shared(3, "sam", noon(2026, 12, 7), {
          visibility: "private",
        });

        const samOpened = shared(4, "sam", noon(2026, 12, 8));
        const samEarlier = shared(5, "sam", noon(2026, 11, 20));
        const authorless = shared(6, null, noon(2026, 12, 9));

        const marks: NoteMarks = { opened: [samOpened.id], since: SINCE };

        expect(
          idsOf(
            familyNews(
              [authorless, samOpened, samPrivate, mine, fromSam, samEarlier],
              { held: [], marks, viewerId: "alex" }
            )
          )
        ).toEqual([fromSam.id]);

        expect(
          familyNews([fromSam], {
            held: [],
            marks: undefined,
            viewerId: "alex",
          })
        ).toEqual([]);
      })
  );

  it.effect("shows the three newest recordings, newest first", () =>
    Effect.sync(() => {
      const third = shared(1, "sam", noon(2026, 12, 3));
      const fifth = shared(2, "kim", noon(2026, 12, 5));
      const second = shared(3, "sam", noon(2026, 12, 2));
      const sixth = shared(4, "kim", noon(2026, 12, 6));
      const fourth = shared(5, "sam", noon(2026, 12, 4));

      expect(
        idsOf(
          familyNews([third, fifth, second, sixth, fourth], {
            held: [],
            marks: { opened: [], since: SINCE },
            viewerId: "alex",
          })
        )
      ).toEqual([sixth.id, fifth.id, fourth.id]);
    })
  );

  it.effect(
    "keeps a note played on this visit in its place and lets no other in",
    () =>
      Effect.sync(() => {
        const oldest = shared(1, "sam", noon(2026, 12, 2));
        const older = shared(2, "sam", noon(2026, 12, 3));
        const played = shared(3, "sam", noon(2026, 12, 4));
        const newest = shared(4, "sam", noon(2026, 12, 5));
        const notes = [newest, played, older, oldest];
        const marks: NoteMarks = { opened: [played.id], since: SINCE };

        expect(
          idsOf(
            familyNews(notes, { held: [played.id], marks, viewerId: "alex" })
          )
        ).toEqual([newest.id, played.id, older.id]);

        expect(
          idsOf(familyNews(notes, { held: [], marks, viewerId: "alex" }))
        ).toEqual([newest.id, older.id, oldest.id]);
      })
  );
});

describe("the note from before", () => {
  it.effect("shows the oldest step that has a note", () =>
    Effect.sync(() => {
      const now = noon(2026, 12, 11);

      const ladder = [
        { day: noon(2024, 12, 11), step: { count: 2, unit: "years" } },
        { day: noon(2025, 12, 11), step: { count: 1, unit: "years" } },
        { day: noon(2026, 6, 11), step: { count: 6, unit: "months" } },
        { day: noon(2026, 9, 11), step: { count: 3, unit: "months" } },
        { day: noon(2026, 11, 11), step: { count: 1, unit: "months" } },
        { day: noon(2026, 12, 4), step: { count: 1, unit: "weeks" } },
      ];

      const notes = ladder.map(({ day }, index) =>
        makeNote(index, { recordedAt: day })
      );

      for (const [index, { step }] of ladder.entries()) {
        const found = replayOf(notes.slice(index).toReversed(), now, utcDay);

        expect(found?.step).toEqual(step);
        expect(found?.note.id).toBe(notes[index]?.id);
      }
    })
  );

  it.effect("shows nothing without a note on one of the days", () =>
    Effect.sync(() => {
      const now = noon(2026, 12, 11);

      const nearMisses = [
        noon(2025, 12, 10),
        noon(2025, 12, 12),
        noon(2026, 6, 10),
        noon(2026, 9, 12),
        noon(2026, 11, 10),
        noon(2026, 11, 12),
        noon(2026, 12, 3),
        noon(2026, 12, 5),
        noon(2026, 12, 11),
      ].map((recordedAt, index) => makeNote(index, { recordedAt }));

      expect(replayOf(nearMisses, now, utcDay)).toBeNull();
      expect(replayOf([], now, utcDay)).toBeNull();
    })
  );

  it.effect("looks at the last day of a shorter month", () =>
    Effect.sync(() => {
      const lastOfFebruary = makeNote(1, { recordedAt: noon(2026, 2, 28) });
      const thirdOfMarch = makeNote(2, { recordedAt: noon(2026, 3, 3) });
      const lastOfJune = makeNote(3, { recordedAt: noon(2026, 6, 30) });
      const firstOfJuly = makeNote(4, { recordedAt: noon(2026, 7, 1) });

      expect(
        replayOf([thirdOfMarch, lastOfFebruary], noon(2026, 3, 31), utcDay)
      ).toEqual({ note: lastOfFebruary, step: { count: 1, unit: "months" } });

      expect(replayOf([thirdOfMarch], noon(2026, 3, 31), utcDay)).toBeNull();

      expect(replayOf([lastOfFebruary], noon(2026, 5, 31), utcDay)).toEqual({
        note: lastOfFebruary,
        step: { count: 3, unit: "months" },
      });

      expect(
        replayOf([firstOfJuly, lastOfJune], noon(2026, 12, 31), utcDay)
      ).toEqual({ note: lastOfJune, step: { count: 6, unit: "months" } });
    })
  );

  it.effect("keeps a leap day's anniversary in February", () =>
    Effect.sync(() => {
      const leapDay = noon(2028, 2, 29);
      const yearBefore = makeNote(1, { recordedAt: noon(2027, 2, 28) });
      const firstOfMarch = makeNote(2, { recordedAt: noon(2027, 3, 1) });
      const lastLeapDay = makeNote(3, { recordedAt: noon(2024, 2, 29) });

      expect(replayOf([firstOfMarch, yearBefore], leapDay, utcDay)).toEqual({
        note: yearBefore,
        step: { count: 1, unit: "years" },
      });

      expect(replayOf([firstOfMarch], leapDay, utcDay)).toBeNull();

      expect(
        replayOf([yearBefore, lastLeapDay, firstOfMarch], leapDay, utcDay)
      ).toEqual({ note: lastLeapDay, step: { count: 4, unit: "years" } });
    })
  );

  it.effect("counts a week back across a month and a year", () =>
    Effect.sync(() => {
      const lastOfDecember = makeNote(1, { recordedAt: noon(2026, 12, 29) });
      const endOfFebruary = makeNote(2, { recordedAt: noon(2028, 2, 26) });

      expect(replayOf([lastOfDecember], noon(2027, 1, 5), utcDay)).toEqual({
        note: lastOfDecember,
        step: { count: 1, unit: "weeks" },
      });

      expect(replayOf([endOfFebruary], noon(2028, 3, 4), utcDay)).toEqual({
        note: endOfFebruary,
        step: { count: 1, unit: "weeks" },
      });
    })
  );

  it.effect("goes by the local calendar day around midnight", () =>
    Effect.sync(() => {
      const beforeMidnight = makeNote(1, {
        recordedAt: Date.UTC(2026, 11, 3, 22, 50),
      });

      const weekAgo = makeNote(2, {
        recordedAt: Date.UTC(2026, 11, 3, 23, 10),
      });

      const dayAfter = makeNote(3, {
        recordedAt: Date.UTC(2026, 11, 4, 23, 10),
      });

      const notes = [dayAfter, weekAgo, beforeMidnight];
      const lateEvening = Date.UTC(2026, 11, 11, 22, 30);
      const pastMidnight = Date.UTC(2026, 11, 11, 23, 20);

      expect(replayOf(notes, lateEvening, warsawDay)?.note.id).toBe(weekAgo.id);

      expect(
        replayOf([dayAfter, beforeMidnight], lateEvening, warsawDay)
      ).toBeNull();

      expect(replayOf(notes, pastMidnight, warsawDay)?.note.id).toBe(
        dayAfter.id
      );
    })
  );

  it.effect("counts calendar days, not hours, when the clocks change", () =>
    Effect.sync(() => {
      const justPastMidnight = makeNote(1, {
        recordedAt: Date.UTC(2026, 2, 22, 23, 10),
      });

      expect(
        replayOf([justPastMidnight], Date.UTC(2026, 2, 29, 22, 30), warsawDay)
      ).toEqual({ note: justPastMidnight, step: { count: 1, unit: "weeks" } });
    })
  );

  it.effect(
    "takes one of a day's notes by the step's number, whatever their order",
    () =>
      Effect.sync(() => {
        const morning = makeNote(3, {
          recordedAt: Date.UTC(2025, 11, 11, 8),
        });

        const midday = makeNote(1, { recordedAt: Date.UTC(2025, 11, 11, 12) });

        const evening = makeNote(2, {
          recordedAt: Date.UTC(2025, 11, 11, 20),
        });

        expect(pick([evening, morning, midday], noon(2026, 12, 11))).toBe(
          morning.id
        );
        expect(pick([midday, evening, morning], noon(2026, 12, 11))).toBe(
          morning.id
        );
        expect(pick([evening, morning, midday], noon(2027, 12, 11))).toBe(
          midday.id
        );
        expect(pick([evening, morning, midday], noon(2029, 12, 11))).toBe(
          morning.id
        );
      })
  );
});

describe("the strip and the card together", () => {
  it.effect("does not bring back a note the strip is still showing", () =>
    Effect.sync(() => {
      const now = noon(2026, 12, 11);

      const lateUpload = shared(1, "sam", noon(2026, 12, 4), {
        receivedAt: noon(2026, 12, 10),
      });

      const unopened = feedOf([lateUpload], {
        held: [],
        marks: { opened: [], since: SINCE },
        now,
        replayed: null,
        viewerId: "alex",
      });

      expect(idsOf(unopened.family)).toEqual([lateUpload.id]);
      expect(unopened.replay).toBeNull();

      const heard = feedOf([lateUpload], {
        held: [],
        marks: { opened: [lateUpload.id], since: SINCE },
        now,
        replayed: null,
        viewerId: "alex",
      });

      expect(heard.family).toEqual([]);
      expect(heard.replay).toEqual({
        note: lateUpload,
        step: { count: 1, unit: "weeks" },
      });
    })
  );

  it.effect("keeps the note being replayed when an older day loads", () =>
    Effect.sync(() => {
      const now = noon(2026, 12, 11);
      const weekAgo = makeNote(1, { recordedAt: noon(2026, 12, 4) });
      const yearAgo = makeNote(2, { recordedAt: noon(2025, 12, 11) });

      const options = {
        held: [],
        marks: { opened: [], since: SINCE },
        now,
        viewerId: "alex",
      };

      expect(
        feedOf([weekAgo, yearAgo], { ...options, replayed: null }).replay?.note
          .id
      ).toBe(yearAgo.id);

      expect(
        feedOf([weekAgo, yearAgo], { ...options, replayed: weekAgo.id }).replay
      ).toEqual({ note: weekAgo, step: { count: 1, unit: "weeks" } });
    })
  );
});
