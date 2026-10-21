import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";

import type { Note } from "../../client/api.js";
import { hasEveryTag } from "../lib/tags.js";

export interface Filters {
  readonly from: number | null;
  readonly query: string;
  readonly tags: readonly string[];
  readonly to: number | null;
}

const time = (value: string | null) => {
  if (value === null || !/^\d+$/u.test(value)) {
    return null;
  }

  return Number(value);
};

export const parseFilters = (params: URLSearchParams): Filters => ({
  from: time(params.get("from")),
  query: params.get("q")?.trim() ?? "",
  tags: [...new Set(params.getAll("tag").filter((tag) => tag !== ""))],
  to: time(params.get("to")),
});

export const filtersToParams = (filters: Filters) => {
  const params = new URLSearchParams();

  if (filters.query !== "") {
    params.set("q", filters.query);
  }

  for (const tag of filters.tags) {
    params.append("tag", tag);
  }

  if (filters.from !== null && filters.to !== null) {
    params.set("from", String(filters.from));
    params.set("to", String(filters.to));
  }

  return params;
};

export const isFiltering = (filters: Filters) =>
  filters.query !== "" || filters.tags.length > 0 || filters.from !== null;

export const applyFilters = (
  notes: readonly Note[],
  filters: Filters,
  matches: ReadonlySet<string> | undefined
) =>
  notes.filter(
    (note) =>
      hasEveryTag(note, filters.tags) &&
      (filters.from === null || note.recordedAt >= filters.from) &&
      (filters.to === null || note.recordedAt <= filters.to) &&
      (filters.query === "" || matches?.has(note.id) === true)
  );

export const useFilters = () => {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(params), [params]);

  const update = useCallback(
    (patch: Partial<Filters>) => {
      setParams(filtersToParams({ ...filters, ...patch }), { replace: true });
    },
    [filters, setParams]
  );

  return [filters, update] as const;
};
