import type { Note } from "../../client/domain/note.js";
import { dayKey } from "../lib/time.js";
import type { NoteMarks } from "../note-marks/note-marks.js";
import { isNew } from "./timeline-view.js";

export const FAMILY_LIMIT = 3;

export interface FamilyNewsOptions {
  readonly held: readonly string[];
  readonly marks: NoteMarks | undefined;
  readonly viewerId: string;
}

export interface ReplayStep {
  readonly count: number;
  readonly unit: "months" | "weeks" | "years";
}

export interface Replay {
  readonly note: Note;
  readonly step: ReplayStep;
}

interface Day {
  readonly day: number;
  readonly month: number;
  readonly year: number;
}

const newestFirst = (left: Note, right: Note) =>
  right.recordedAt - left.recordedAt || right.id.localeCompare(left.id);

const oldestFirst = (left: Note, right: Note) => newestFirst(right, left);

export const familyNews = (
  notes: readonly Note[],
  { held, marks, viewerId }: FamilyNewsOptions
): readonly Note[] => {
  const fromOthers = notes
    .filter(
      (note) =>
        note.visibility === "workspace" &&
        note.ownerId !== null &&
        note.ownerId !== viewerId
    )
    .toSorted(newestFirst);

  const kept = fromOthers.filter((note) => held.includes(note.id));

  const fresh = fromOthers
    .filter((note) => !held.includes(note.id) && isNew(note, marks))
    .slice(0, Math.max(0, FAMILY_LIMIT - kept.length));

  return [...kept, ...fresh].toSorted(newestFirst);
};

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isLeapYear = (year: number) =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const lastDayOf = (year: number, month: number) =>
  month === 2 && isLeapYear(year) ? 29 : (MONTH_DAYS[month - 1] ?? 31);

const dayOf = (key: string): Day => ({
  day: Number(key.slice(8, 10)),
  month: Number(key.slice(5, 7)),
  year: Number(key.slice(0, 4)),
});

const keyOf = ({ day, month, year }: Day) =>
  [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");

const monthsBefore = (today: Day, months: number): Day => {
  const index = today.year * 12 + (today.month - 1) - months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;

  return { day: Math.min(today.day, lastDayOf(year, month)), month, year };
};

const weekBefore = (today: Day): Day => {
  if (today.day > 7) {
    return { ...today, day: today.day - 7 };
  }

  const before = monthsBefore({ ...today, day: 1 }, 1);

  return {
    ...before,
    day: lastDayOf(before.year, before.month) + today.day - 7,
  };
};

const RECENT_STEPS: readonly ReplayStep[] = [
  { count: 6, unit: "months" },
  { count: 3, unit: "months" },
  { count: 1, unit: "months" },
  { count: 1, unit: "weeks" },
];

const targetOf = (today: Day, step: ReplayStep) => {
  if (step.unit === "weeks") {
    return weekBefore(today);
  }

  return monthsBefore(
    today,
    step.unit === "years" ? step.count * 12 : step.count
  );
};

export const replayOf = (
  notes: readonly Note[],
  now: number,
  dayKeyOf: (ms: number) => string = dayKey
): Replay | null => {
  const byDay = new Map<string, Note[]>();
  let oldest = now;

  for (const note of notes) {
    const key = dayKeyOf(note.recordedAt);
    const sameDay = byDay.get(key);

    oldest = Math.min(oldest, note.recordedAt);

    if (sameDay === undefined) {
      byDay.set(key, [note]);
    } else {
      sameDay.push(note);
    }
  }

  const today = dayOf(dayKeyOf(now));
  const years = Math.max(0, today.year - dayOf(dayKeyOf(oldest)).year);

  const steps: readonly ReplayStep[] = [
    ...Array.from({ length: years }, (_, index): ReplayStep => ({
      count: years - index,
      unit: "years",
    })),
    ...RECENT_STEPS,
  ];

  for (const step of steps) {
    const sameDay = (byDay.get(keyOf(targetOf(today, step))) ?? []).toSorted(
      oldestFirst
    );

    const note = sameDay[(step.count - 1) % Math.max(1, sameDay.length)];

    if (note !== undefined) {
      return { note, step };
    }
  }

  return null;
};

export const feedOf = (
  notes: readonly Note[],
  options: FamilyNewsOptions & {
    readonly now: number;
    readonly replayed: string | null;
  }
) => {
  const family = familyNews(notes, options);
  const older = notes.filter((note) => !family.includes(note));

  return {
    family,
    replay:
      replayOf(
        older.filter((note) => note.id === options.replayed),
        options.now
      ) ?? replayOf(older, options.now),
  };
};
