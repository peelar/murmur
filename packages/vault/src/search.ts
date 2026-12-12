import type { Excerpt } from "@fonoteka/core";

const MAX_WORDS = 8;

const MAX_EXPANSIONS = 24;

const MIN_STEM = 4;

const HIT_START = "\u0002";

const HIT_END = "\u0003";

export const fold = (text: string) =>
  text.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();

export const queryWords = (query: string) =>
  [...new Set(fold(query).match(/[\p{L}\p{N}]+/gu))].slice(0, MAX_WORDS);

const allowedEdits = (word: string) => {
  if (word.length >= 8) {
    return 2;
  }

  return word.length >= 4 ? 1 : 0;
};

export const editDistance = (a: string, b: string, limit: number) => {
  if (Math.abs(a.length - b.length) > limit) {
    return limit + 1;
  }

  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let best = i;

    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;

      let cell = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost
      );

      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cell = Math.min(cell, (before[j - 2] ?? 0) + 1);
      }

      current.push(cell);
      best = Math.min(best, cell);
    }

    if (best > limit) {
      return limit + 1;
    }

    before = previous;
    previous = current;
  }

  return previous[b.length] ?? limit + 1;
};

const sharedPrefix = (a: string, b: string) => {
  let length = 0;

  while (length < a.length && a[length] === b[length]) {
    length += 1;
  }

  return length;
};

const closeness = (word: string, term: string) => {
  const edits = allowedEdits(word);
  const distance = editDistance(word, term, edits);

  if (distance <= edits) {
    return distance;
  }

  const prefix = sharedPrefix(word, term);

  return prefix >= MIN_STEM && prefix >= Math.max(word.length, term.length) - 3
    ? edits + 1
    : null;
};

export const nearTerms = (
  word: string,
  vocabulary: readonly { readonly docs: number; readonly term: string }[]
) =>
  vocabulary
    .flatMap(({ docs, term }) => {
      const score = term === word ? 0 : closeness(word, term);

      return score === null ? [] : [{ docs, score, term }];
    })
    .toSorted((a, b) => a.score - b.score || b.docs - a.docs)
    .slice(0, MAX_EXPANSIONS)
    .map(({ term }) => term);

const quoted = (term: string) => `"${term}"`;

export const exactMatch = (words: readonly string[]) =>
  words
    .map((word, index) =>
      index === words.length - 1 ? `${quoted(word)}*` : quoted(word)
    )
    .join(" ");

export const nearMatch = (
  words: readonly string[],
  near: ReadonlyMap<string, readonly string[]>
) => {
  const groups = words.map((word, index) => {
    const terms = (near.get(word) ?? []).map(quoted);
    const own = index === words.length - 1 ? [`${quoted(word)}*`] : [];
    const options = [...own, ...terms];

    return options.length === 0 ? null : `(${options.join(" OR ")})`;
  });

  return groups.includes(null) ? null : groups.join(" AND ");
};

export const SNIPPET_MARKS = { end: HIT_END, start: HIT_START } as const;

export const excerptOf = (snippet: string | null): Excerpt | null => {
  if (snippet === null || !snippet.includes(HIT_START)) {
    return null;
  }

  return snippet
    .split(HIT_START)
    .flatMap((chunk, index) => {
      if (index === 0) {
        return [{ match: false, text: chunk }];
      }

      const [hit = "", rest = ""] = chunk.split(HIT_END);

      return [
        { match: true, text: hit },
        { match: false, text: rest },
      ];
    })
    .filter((part) => part.text !== "");
};
