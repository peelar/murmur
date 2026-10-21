import type { Note, TaxonomyEntry } from "../../client/api.js";

export const TONES = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;

export type Tone = (typeof TONES)[number] | "none";

export interface TagInfo {
  readonly count: number;
  readonly description: string | null;
  readonly name: string;
  readonly tag: string;
  readonly tone: Tone;
}

const toneAt = (index: number): Tone => TONES[index % TONES.length] ?? "none";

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

  const fromTaxonomy = taxonomy.map((entry, index): TagInfo => ({
    count: counts.get(entry.tag) ?? 0,
    description: entry.description,
    name: entry.name,
    tag: entry.tag,
    tone: toneAt(index),
  }));

  const unconfigured = [...counts.entries()]
    .filter(([tag]) => !configured.has(tag))
    .toSorted(
      ([leftTag, left], [rightTag, right]) =>
        right - left || leftTag.localeCompare(rightTag)
    )
    .map(([tag, count], index): TagInfo => ({
      count,
      description: null,
      name: displayName(tag),
      tag,
      tone:
        taxonomy.length === 0 && index < TONES.length ? toneAt(index) : "none",
    }));

  return [...fromTaxonomy, ...unconfigured];
};

export const hasEveryTag = (note: Note, selected: readonly string[]) =>
  selected.every((tag) => note.tags.includes(tag));

export interface Relation {
  readonly note: Note;
  readonly shared: readonly string[];
}

export const relatedNotes = (
  note: Note,
  notes: readonly Note[],
  limit: number
): readonly Relation[] =>
  notes
    .flatMap((other): readonly Relation[] => {
      const shared = note.tags.filter((tag) => other.tags.includes(tag));

      return other.id === note.id || shared.length === 0
        ? []
        : [{ note: other, shared }];
    })
    .toSorted(
      (left, right) =>
        right.shared.length - left.shared.length ||
        Math.abs(left.note.recordedAt - note.recordedAt) -
          Math.abs(right.note.recordedAt - note.recordedAt) ||
        left.note.id.localeCompare(right.note.id)
    )
    .slice(0, limit);
