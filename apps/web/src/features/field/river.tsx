import { scaleTime } from "d3-scale";
import { timeMonth } from "d3-time";
import { useMemo, useState } from "react";

import type { Note } from "../../client/api.js";
import { headingOf } from "../lib/notes.js";
import { layoutRiver, UNTAGGED } from "../lib/river.js";
import type { TagInfo } from "../lib/tags.js";
import { momentLabel, monthLabel } from "../lib/time.js";
import { useBrush } from "./use-brush.js";
import type { Brush } from "./use-brush.js";
import { useWidth } from "./use-width.js";

import styles from "./river.module.css";

const LANE = 28;

const AXIS = 22;

const MIN_TICK_GAP = 72;

export interface RiverProps {
  readonly domain: Brush;
  readonly lanes: readonly TagInfo[];
  readonly matches: ReadonlySet<string>;
  readonly notes: readonly Note[];
  readonly now: number;
  readonly onOpen: (id: string) => void;
  readonly onRange: (range: Brush | null) => void;
  readonly range: Brush | null;
  readonly untagged: boolean;
}

const monthTicks = (domain: Brush, width: number) => {
  const scale = scaleTime().domain([domain.from, domain.to]).range([0, width]);

  const months = scale
    .ticks(timeMonth.every(1) ?? timeMonth)
    .map((tick) => tick.getTime());

  const step = Math.max(
    1,
    Math.ceil(months.length / Math.max(1, Math.floor(width / MIN_TICK_GAP)))
  );

  return months
    .filter((_, index) => index % step === 0)
    .map((time) => ({ time, x: scale(time) }));
};

export const River = ({
  domain,
  lanes,
  matches,
  notes,
  now,
  onOpen,
  onRange,
  range,
  untagged,
}: RiverProps) => {
  const [plot, width] = useWidth<HTMLDivElement>();
  const [hovered, setHovered] = useState<string | null>(null);

  const brush = useBrush(width, domain, onRange, () => {
    if (hovered !== null) {
      onOpen(hovered);
    }
  });

  const laneTags = useMemo(
    () => [...lanes.map((lane) => lane.tag), ...(untagged ? [UNTAGGED] : [])],
    [lanes, untagged]
  );

  const tones = useMemo(
    () => new Map(lanes.map((lane) => [lane.tag, lane.tone])),
    [lanes]
  );

  const layout = useMemo(
    () =>
      layoutRiver({
        from: domain.from,
        laneHeight: LANE,
        lanes: laneTags,
        notes,
        to: domain.to,
        width,
      }),
    [domain, laneTags, notes, width]
  );

  const byId = useMemo(
    () => new Map<string, Note>(notes.map((note) => [note.id, note])),
    [notes]
  );

  const ticks = useMemo(() => monthTicks(domain, width), [domain, width]);
  const hoveredNote = hovered === null ? undefined : byId.get(hovered);
  const hoveredDot = layout.dots.find((dot) => dot.id === hovered);

  const xAt = (time: number) =>
    ((time - domain.from) / Math.max(1, domain.to - domain.from)) * width;

  const className = (id: string, base: string, hot: string) => {
    if (id === hovered) {
      return `${base} ${hot}`;
    }

    return matches.has(id) ? base : `${base} ${styles.dim}`;
  };

  return (
    <section aria-label="Notes over time, by tag" className={styles.river}>
      <div aria-hidden="true" className={styles.labels}>
        {lanes.map((lane) => (
          <span className={styles.label} data-tone={lane.tone} key={lane.tag}>
            {lane.name}
          </span>
        ))}
        {untagged ? <span className={styles.label}>no tag</span> : null}
      </div>
      <div
        aria-hidden="true"
        className={styles.plot}
        ref={plot}
        {...brush.handlers}
      >
        {width > 0 ? (
          <svg
            className={styles.svg}
            height={layout.height + AXIS}
            viewBox={`0 0 ${width} ${layout.height + AXIS}`}
            width={width}
          >
            {range === null ? null : (
              <rect
                className={styles.range}
                height={layout.height}
                rx={6}
                width={Math.max(2, xAt(range.to) - xAt(range.from))}
                x={xAt(range.from)}
                y={0}
              />
            )}
            {brush.selection === null ? null : (
              <rect
                className={styles.range}
                height={layout.height}
                rx={6}
                width={brush.selection.right - brush.selection.left}
                x={brush.selection.left}
                y={0}
              />
            )}
            {laneTags.map((lane, index) => (
              <line
                className={styles.lane}
                key={lane}
                x1={0}
                x2={width}
                y1={(index + 0.5) * LANE}
                y2={(index + 0.5) * LANE}
              />
            ))}
            {layout.stems.map((stem) => (
              <line
                className={className(
                  stem.id,
                  styles.stem ?? "",
                  styles.hotStem ?? ""
                )}
                key={stem.id}
                x1={stem.x}
                x2={stem.x}
                y1={stem.top}
                y2={stem.bottom}
              />
            ))}
            {layout.dots.map((dot) => (
              <circle
                className={className(
                  dot.id,
                  styles.dot ?? "",
                  styles.hot ?? ""
                )}
                cx={dot.x}
                cy={dot.y}
                data-tone={tones.get(dot.lane) ?? "none"}
                key={`${dot.id}:${dot.lane}`}
                onPointerEnter={() => {
                  setHovered(dot.id);
                }}
                onPointerLeave={() => {
                  setHovered(null);
                }}
                r={dot.id === hovered ? 6 : 4.5}
              />
            ))}
            {ticks.map((tick) => (
              <g
                key={tick.time}
                transform={`translate(${tick.x} ${layout.height})`}
              >
                <line className={styles.tickLine} y1={4} y2={8} />
                <text className={styles.tick} textAnchor="middle" y={AXIS}>
                  {monthLabel(tick.time, now)}
                </text>
              </g>
            ))}
          </svg>
        ) : null}
        {hoveredNote === undefined || hoveredDot === undefined ? null : (
          <div
            className={styles.tip}
            style={{
              left: Math.min(Math.max(hoveredDot.x, 96), width - 96),
              top: hoveredDot.y,
            }}
          >
            <span className={styles.tipTitle}>
              {headingOf(hoveredNote).title}
            </span>
            <span className={styles.tipMeta}>
              {momentLabel(hoveredNote.recordedAt, now)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
};
