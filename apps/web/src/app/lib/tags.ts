import type { Note } from "../../client/domain/note.js";
import type { TaxonomyEntry } from "../../client/domain/taxonomy.js";

export type Tone = TaxonomyEntry["tone"] | "none";

export interface TagInfo {
  readonly count: number;
  readonly description: string | null;
  readonly name: string;
  readonly tag: string;
  readonly tone: Tone;
}

export const displayName = (tag: string) => tag.replaceAll("-", " ");

const countTags = (notes: readonly Note[]) => {
  const counts = new Map<string, number>();

  for (const note of notes) {
    for (const tag of note.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return counts;
};

export const buildTags = (
  notes: readonly Note[],
  taxonomy: readonly TaxonomyEntry[]
): readonly TagInfo[] => {
  const counts = countTags(notes);
  const configured = new Set(taxonomy.map((entry) => entry.tag));

  const fromTaxonomy = taxonomy.map((entry): TagInfo => ({
    count: counts.get(entry.tag) ?? 0,
    description: entry.description,
    name: entry.name,
    tag: entry.tag,
    tone: entry.tone,
  }));

  const unlisted = [...counts.entries()]
    .filter(([tag]) => !configured.has(tag))
    .toSorted(
      ([leftTag, left], [rightTag, right]) =>
        right - left || leftTag.localeCompare(rightTag)
    )
    .map(([tag, count]): TagInfo => ({
      count,
      description: null,
      name: displayName(tag),
      tag,
      tone: "none",
    }));

  return [...fromTaxonomy, ...unlisted];
};

export const hasEveryTag = (note: Note, selected: readonly string[]) =>
  selected.every((tag) => note.tags.includes(tag));
