export const UNTAGGED = "";

export interface RiverNote {
  readonly id: string;
  readonly recordedAt: number;
  readonly tags: readonly string[];
}

export interface RiverInput {
  readonly from: number;
  readonly lanes: readonly string[];
  readonly laneHeight: number;
  readonly notes: readonly RiverNote[];
  readonly to: number;
  readonly width: number;
}

export interface RiverDot {
  readonly id: string;
  readonly lane: string;
  readonly x: number;
  readonly y: number;
}

export interface RiverStem {
  readonly bottom: number;
  readonly id: string;
  readonly top: number;
  readonly x: number;
}

export interface RiverLayout {
  readonly dots: readonly RiverDot[];
  readonly height: number;
  readonly stems: readonly RiverStem[];
}

export const xOf = (time: number, from: number, to: number, width: number) =>
  to <= from ? width / 2 : ((time - from) / (to - from)) * width;

export const layoutRiver = ({
  from,
  lanes,
  laneHeight,
  notes,
  to,
  width,
}: RiverInput): RiverLayout => {
  const laneY = new Map(
    lanes.map((lane, index) => [lane, (index + 0.5) * laneHeight])
  );

  const dots: RiverDot[] = [];
  const stems: RiverStem[] = [];

  for (const note of notes) {
    if (note.recordedAt < from || note.recordedAt > to) {
      continue;
    }

    const x = xOf(note.recordedAt, from, to, width);
    const own = note.tags.length === 0 ? [UNTAGGED] : note.tags;
    const ys: number[] = [];

    for (const lane of own) {
      const y = laneY.get(lane);

      if (y !== undefined) {
        dots.push({ id: note.id, lane, x, y });
        ys.push(y);
      }
    }

    if (ys.length > 1) {
      stems.push({
        bottom: Math.max(...ys),
        id: note.id,
        top: Math.min(...ys),
        x,
      });
    }
  }

  return { dots, height: lanes.length * laneHeight, stems };
};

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
