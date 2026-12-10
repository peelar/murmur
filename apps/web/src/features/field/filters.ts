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
