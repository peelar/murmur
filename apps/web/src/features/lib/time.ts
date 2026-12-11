import { localeTag } from "../../client/i18n/locale.js";
import { t } from "../../client/i18n/messages.js";

const DAY_MS = 86_400_000;

export const LOCALE = localeTag;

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

export const currentTime = () =>
  Math.floor(performance.timeOrigin + performance.now());

export const dayKey = (ms: number) => dayParts.format(ms);

const yearOf = (ms: number) => dayKey(ms).slice(0, 4);

export const dayLabel = (ms: number, now: number) => {
  const key = dayKey(ms);

  if (key === dayKey(now)) {
    return t.time.today;
  }

  if (key === dayKey(now - DAY_MS)) {
    return t.time.yesterday;
  }

  return yearOf(ms) === yearOf(now)
    ? weekdayDayMonth.format(ms)
    : dayMonthYear.format(ms);
};

export const timeLabel = (ms: number) => shortTime.format(ms);

export const momentLabel = (ms: number, now: number) =>
  `${dayLabel(ms, now)}, ${timeLabel(ms)}`;

export const durationLabel = (ms: number) => {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
};
