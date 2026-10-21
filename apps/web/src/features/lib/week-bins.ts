export interface WeekBin {
  readonly count: number;
  readonly end: number;
  readonly start: number;
}

export const WEEK_MS = 7 * 86_400_000;

export const weekBins = (
  times: readonly number[],
  from: number,
  to: number
): readonly WeekBin[] => {
  const weeks = Math.max(1, Math.ceil((to - from) / WEEK_MS));

  const bins = Array.from({ length: weeks }, (_, index) => ({
    count: 0,
    end: Math.min(to, from + (index + 1) * WEEK_MS),
    start: from + index * WEEK_MS,
  }));

  for (const time of times) {
    if (time < from || time > to) {
      continue;
    }

    const bin = bins[Math.min(weeks - 1, Math.floor((time - from) / WEEK_MS))];

    if (bin !== undefined) {
      bin.count += 1;
    }
  }

  return bins;
};
