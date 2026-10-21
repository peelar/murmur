import { useMemo } from "react";

import { monthLabel } from "../lib/time.js";
import { weekBins } from "../lib/week-bins.js";
import { useBrush } from "./use-brush.js";
import type { Brush } from "./use-brush.js";
import { useWidth } from "./use-width.js";

import styles from "./week-strip.module.css";

const HEIGHT = 48;

const GAP = 2;

const MAX_BAR = 8;

export interface WeekStripProps {
  readonly domain: Brush;
  readonly now: number;
  readonly onRange: (range: Brush | null) => void;
  readonly range: Brush | null;
  readonly times: readonly number[];
}

export const WeekStrip = ({
  domain,
  now,
  onRange,
  range,
  times,
}: WeekStripProps) => {
  const [plot, width] = useWidth<HTMLDivElement>();

  const bins = useMemo(
    () => weekBins(times, domain.from, domain.to),
    [domain, times]
  );

  const tallest = Math.max(1, ...bins.map((bin) => bin.count));
  const slot = width / Math.max(1, bins.length);

  const brush = useBrush(width, domain, onRange, () => {
    onRange(null);
  });

  const inRange = (start: number, end: number) =>
    range !== null && end > range.from && start < range.to;

  return (
    <section aria-label="Notes per week" className={styles.strip}>
      <div
        aria-hidden="true"
        className={styles.plot}
        ref={plot}
        {...brush.handlers}
      >
        {width > 0 ? (
          <svg className={styles.svg} height={HEIGHT} width={width}>
            {brush.selection === null ? null : (
              <rect
                className={styles.range}
                height={HEIGHT}
                rx={4}
                width={brush.selection.right - brush.selection.left}
                x={brush.selection.left}
              />
            )}
            {bins.map((bin, index) => {
              const height =
                bin.count === 0 ? 2 : 8 + (bin.count / tallest) * (HEIGHT - 16);

              const barWidth = Math.max(1, Math.min(MAX_BAR, slot - GAP));

              return (
                <rect
                  className={
                    inRange(bin.start, bin.end) ? styles.active : styles.bar
                  }
                  height={height}
                  key={bin.start}
                  rx={Math.min(2, barWidth / 2)}
                  width={barWidth}
                  x={index * slot + (slot - barWidth) / 2}
                  y={HEIGHT - height}
                />
              );
            })}
          </svg>
        ) : null}
      </div>
      <div aria-hidden="true" className={styles.axis}>
        <span>{monthLabel(domain.from, now)}</span>
        <span>{monthLabel(domain.to, now)}</span>
      </div>
    </section>
  );
};
