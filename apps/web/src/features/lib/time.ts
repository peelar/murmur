const DAY_MS = 86_400_000;

export const LOCALE = "en-GB";

const dayParts = new Intl.DateTimeFormat("en-CA", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const weekdayDayMonth = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "long",
  weekday: "long",
});

const dayMonthYear = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const shortTime = new Intl.DateTimeFormat(LOCALE, { timeStyle: "short" });

const monthShort = new Intl.DateTimeFormat(LOCALE, { month: "short" });

const monthYear = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  year: "numeric",
});

const machine = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeStyle: "medium",
});

export const machineTime = (ms: number) => machine.format(ms).replace(" ", "T");

export const currentTime = () =>
  Math.floor(performance.timeOrigin + performance.now());

export const dayKey = (ms: number) => dayParts.format(ms);

const yearOf = (ms: number) => dayKey(ms).slice(0, 4);

export const dayLabel = (ms: number, now: number) => {
  const key = dayKey(ms);

  if (key === dayKey(now)) {
    return "Today";
  }

  if (key === dayKey(now - DAY_MS)) {
    return "Yesterday";
  }

  return yearOf(ms) === yearOf(now)
    ? weekdayDayMonth.format(ms)
    : dayMonthYear.format(ms);
};

export const timeLabel = (ms: number) => shortTime.format(ms);

export const momentLabel = (ms: number, now: number) =>
  `${dayLabel(ms, now)}, ${timeLabel(ms)}`;

export const monthLabel = (ms: number, now: number) =>
  yearOf(ms) === yearOf(now) ? monthShort.format(ms) : monthYear.format(ms);

export const durationLabel = (ms: number) => {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
};

export interface DayGroup<A> {
  readonly items: readonly A[];
  readonly key: string;
  readonly label: string;
}

export const groupByDay = <A extends { readonly recordedAt: number }>(
  items: readonly A[],
  now: number
): readonly DayGroup<A>[] => {
  const groups: { items: A[]; key: string; label: string }[] = [];

  for (const item of items) {
    const key = dayKey(item.recordedAt);
    const last = groups.at(-1);

    if (last?.key === key) {
      last.items.push(item);
    } else {
      groups.push({
        items: [item],
        key,
        label: dayLabel(item.recordedAt, now),
      });
    }
  }

  return groups;
};
