import { XIcon } from "@phosphor-icons/react";
import { useMemo } from "react";
import { useNavigate } from "react-router";

import type { Note } from "../../client/api.js";
import { PAGE_SIZE } from "../../client/api.js";
import {
  MAX_VAULT_PAGES,
  useSearch,
  useTaxonomy,
  useVault,
} from "../../client/queries.js";
import { buildTags } from "../lib/tags.js";
import type { TagInfo } from "../lib/tags.js";
import { currentTime, LOCALE } from "../lib/time.js";
import { Button } from "../ui/button.js";
import { applyFilters, isFiltering, useFilters } from "./filters.js";
import type { Filters } from "./filters.js";
import { NoteList, NoteListSkeleton } from "./note-list.js";
import { River } from "./river.js";
import { TagFilter } from "./tag-filter.js";
import type { Brush } from "./use-brush.js";
import { WeekStrip } from "./week-strip.js";

import styles from "./field-view.module.css";

const DAY_MS = 86_400_000;

const shortDate = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "short",
});

const noun = (count: number) => (count === 1 ? "note" : "notes");

const countLabel = (shown: number, total: number, filtering: boolean) =>
  filtering ? `${shown} of ${total} ${noun(total)}` : `${total} ${noun(total)}`;

const rangeOf = (filters: Filters): Brush | null =>
  filters.from === null || filters.to === null
    ? null
    : { from: filters.from, to: filters.to };

interface SummaryProps {
  readonly filters: Filters;
  readonly loading: boolean;
  readonly onClear: () => void;
  readonly onClearRange: () => void;
  readonly shown: number;
  readonly total: number;
  readonly truncated: boolean;
}

const Summary = ({
  filters,
  loading,
  onClear,
  onClearRange,
  shown,
  total,
  truncated,
}: SummaryProps) => {
  const range = rangeOf(filters);
  const filtering = isFiltering(filters);

  return (
    <div aria-live="polite" className={styles.summary}>
      <span className={styles.count}>
        {loading ? " " : countLabel(shown, total, filtering)}
        {truncated ? ` · newest ${MAX_VAULT_PAGES * PAGE_SIZE} loaded` : ""}
      </span>
      {range === null ? null : (
        <button
          aria-label="Clear dates"
          className={styles.chip}
          onClick={onClearRange}
          type="button"
        >
          {shortDate.formatRange(range.from, range.to)}
          <XIcon size={14} />
        </button>
      )}
      {filtering ? (
        <Button onClick={onClear} size="small">
          Clear filters
        </Button>
      ) : null}
    </div>
  );
};

interface OverviewProps {
  readonly matches: ReadonlySet<string>;
  readonly notes: readonly Note[];
  readonly now: number;
  readonly onRange: (range: Brush | null) => void;
  readonly range: Brush | null;
  readonly used: readonly TagInfo[];
}

const Overview = ({
  matches,
  notes,
  now,
  onRange,
  range,
  used,
}: OverviewProps) => {
  const navigate = useNavigate();
  const times = useMemo(() => notes.map((note) => note.recordedAt), [notes]);

  const domain = useMemo((): Brush => {
    const earliest = notes.at(-1)?.recordedAt ?? now;

    return {
      from: Math.min(earliest - 2 * DAY_MS, now - 30 * DAY_MS),
      to: now + DAY_MS,
    };
  }, [now, notes]);

  return (
    <>
      <div className={styles.wide}>
        <River
          domain={domain}
          lanes={used}
          matches={matches}
          notes={notes}
          now={now}
          onOpen={(id) => {
            void navigate(`/n/${id}`);
          }}
          onRange={onRange}
          range={range}
          untagged={notes.some((note) => note.tags.length === 0)}
        />
      </div>
      <div className={styles.narrow}>
        <WeekStrip
          domain={domain}
          now={now}
          onRange={onRange}
          range={range}
          times={times}
        />
      </div>
    </>
  );
};

export const FieldView = () => {
  const vault = useVault();
  const taxonomy = useTaxonomy();
  const [filters, update] = useFilters();
  const search = useSearch(filters.query);
  const now = useMemo(() => currentTime(), []);

  const tags = useMemo(
    () => buildTags(vault.notes, taxonomy.data ?? []),
    [vault.notes, taxonomy.data]
  );

  const tagsByName = useMemo(
    () => new Map(tags.map((tag) => [tag.tag, tag])),
    [tags]
  );

  const used = useMemo(() => tags.filter((tag) => tag.count > 0), [tags]);

  const listed = useMemo(
    () =>
      tags.filter(
        (tag) =>
          tag.count > 0 ||
          tag.description !== null ||
          filters.tags.includes(tag.tag)
      ),
    [filters.tags, tags]
  );

  const shown = useMemo(
    () => applyFilters(vault.notes, filters, search.data),
    [filters, search.data, vault.notes]
  );

  const matches = useMemo(() => new Set(shown.map((note) => note.id)), [shown]);
  const busy = vault.loading || (filters.query !== "" && search.isPending);

  const setRange = (next: Brush | null) => {
    update(
      next === null
        ? { from: null, to: null }
        : { from: next.from, to: next.to }
    );
  };

  if (vault.error !== null && vault.notes.length === 0) {
    return (
      <div className={styles.empty} role="alert">
        <p className={styles.problem}>{vault.error.message}</p>
        <Button
          onClick={() => {
            void vault.retry();
          }}
          tone="outline"
        >
          Try again
        </Button>
      </div>
    );
  }

  if (!vault.loading && vault.notes.length === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>No notes</p>
      </div>
    );
  }

  return (
    <div className={styles.field}>
      <div className={styles.tags}>
        {listed.length > 0 ? (
          <TagFilter
            onChange={(next) => {
              update({ tags: next });
            }}
            selected={filters.tags}
            tags={listed}
          />
        ) : null}
      </div>
      <div className={styles.content}>
        {vault.notes.length > 0 ? (
          <Overview
            matches={matches}
            notes={vault.notes}
            now={now}
            onRange={setRange}
            range={rangeOf(filters)}
            used={used}
          />
        ) : null}
        <Summary
          filters={filters}
          loading={vault.loading}
          onClear={() => {
            update({ from: null, query: "", tags: [], to: null });
          }}
          onClearRange={() => {
            setRange(null);
          }}
          shown={shown.length}
          total={vault.notes.length}
          truncated={vault.truncated}
        />
        {busy ? <NoteListSkeleton /> : null}
        {!busy && shown.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>No matching notes</p>
          </div>
        ) : null}
        {busy ? null : (
          <NoteList now={now} notes={shown} tagsByName={tagsByName} />
        )}
      </div>
    </div>
  );
};
