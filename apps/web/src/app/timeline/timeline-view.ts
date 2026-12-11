import type { Note } from "../../client/domain/note.js";
import { t } from "../../client/i18n/messages.js";
import { dayKey, LOCALE } from "../../features/lib/time.js";
import type { NoteMarks } from "../note-marks/note-marks.js";
import type { Show } from "../routes.js";

export interface TimelineFilters {
  readonly by: string | undefined;
  readonly keepId?: string | null;
  readonly show: Show;
  readonly tags: readonly string[];
}

export interface Recorder {
  readonly id: string;
  readonly name: string;
}

export interface DayGroup {
  readonly day: string;
  readonly key: string;
  readonly notes: readonly Note[];
  readonly weekday: string;
}

export interface MonthGroup {
  readonly days: readonly DayGroup[];
  readonly key: string;
  readonly label: string;
  readonly longLabel: string;
}

const dayNumber = new Intl.DateTimeFormat(LOCALE, { day: "numeric" });

const weekdayShort = new Intl.DateTimeFormat(LOCALE, { weekday: "short" });

const monthName = new Intl.DateTimeFormat(LOCALE, { month: "long" });

const monthYear = new Intl.DateTimeFormat(LOCALE, {
  month: "long",
  year: "numeric",
});

const audienceMatches = (note: Note, show: Show) => {
  if (show === "private") {
    return note.visibility === "private";
  }

  return show === "shared" ? note.visibility === "workspace" : true;
};

export const filterNotes = (
  notes: readonly Note[],
  filters: TimelineFilters
): readonly Note[] =>
  notes.filter(
    (note) =>
      (note.id === filters.keepId || audienceMatches(note, filters.show)) &&
      (filters.by === undefined || note.ownerId === filters.by) &&
      filters.tags.every((tag) => note.tags.includes(tag))
  );

export const recorderName = (note: Note) =>
  note.ownerName ?? note.deviceName ?? t.timeline.unknownRecorder;

export const recordersOf = (notes: readonly Note[]): readonly Recorder[] => {
  const recorders = new Map<string, string>();

  for (const note of notes) {
    if (note.ownerId !== null && !recorders.has(note.ownerId)) {
      recorders.set(note.ownerId, recorderName(note));
    }
  }

  return [...recorders.entries()]
    .map(([id, name]) => ({ id, name }))
    .toSorted(
      (left, right) =>
        left.name.localeCompare(right.name, LOCALE) ||
        left.id.localeCompare(right.id)
    );
};

const monthKey = (ms: number) => dayKey(ms).slice(0, 7);

export const groupByMonth = (
  notes: readonly Note[],
  now: number
): readonly MonthGroup[] => {
  const year = dayKey(now).slice(0, 4);

  const months: {
    days: { key: string; notes: Note[]; at: number }[];
    key: string;
    at: number;
  }[] = [];

  for (const note of notes.toSorted(
    (left, right) =>
      right.recordedAt - left.recordedAt || right.id.localeCompare(left.id)
  )) {
    const key = monthKey(note.recordedAt);
    const day = dayKey(note.recordedAt);
    let month = months.at(-1);

    if (month?.key !== key) {
      month = { at: note.recordedAt, days: [], key };
      months.push(month);
    }

    const last = month.days.at(-1);

    if (last?.key === day) {
      last.notes.push(note);
    } else {
      month.days.push({ at: note.recordedAt, key: day, notes: [note] });
    }
  }

  return months.map((month) => ({
    days: month.days.map((day) => ({
      day: dayNumber.format(day.at),
      key: day.key,
      notes: day.notes,
      weekday: weekdayShort.format(day.at),
    })),
    key: month.key,
    label:
      month.key.slice(0, 4) === year
        ? monthName.format(month.at)
        : monthYear.format(month.at),
    longLabel: monthYear.format(month.at),
  }));
};

export const isNew = (note: Note, marks?: NoteMarks) =>
  marks !== undefined &&
  note.receivedAt > marks.since &&
  !marks.opened.includes(note.id);
