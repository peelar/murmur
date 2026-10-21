import { Schema } from "effect";

import { normalizeTags } from "./tags.js";

export const MAX_TAXONOMY_TAGS = 24;

export const MAX_TAG_NAME_LENGTH = 32;

export const MAX_TAG_DESCRIPTION_LENGTH = 280;

export const TONES = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;

export const ToneSchema = Schema.Literals(TONES);

export type Tone = typeof ToneSchema.Type;

export const TagDefinitionSchema = Schema.Struct({
  description: Schema.Trim.check(
    Schema.isNonEmpty(),
    Schema.isMaxLength(MAX_TAG_DESCRIPTION_LENGTH)
  ).annotate({
    description:
      "What the tag is for, written so a model can tell which notes belong",
  }),
  name: Schema.Trim.check(
    Schema.isNonEmpty(),
    Schema.isMaxLength(MAX_TAG_NAME_LENGTH)
  ).annotate({ description: "Tag name as shown" }),
});

export type TagDefinition = typeof TagDefinitionSchema.Type;

export const TagListSchema = Schema.Array(TagDefinitionSchema).check(
  Schema.isMaxLength(MAX_TAXONOMY_TAGS),
  Schema.makeFilter((tags) => {
    const slugs = tags.flatMap((tag) => normalizeTags([tag.name]));

    return slugs.length === tags.length && new Set(slugs).size === tags.length
      ? undefined
      : "Tag names must produce distinct, nonempty normalized tags";
  })
);

export const TaxonomyEntrySchema = Schema.Struct({
  description: Schema.String.annotate({
    description: "What the tag is for",
  }),
  name: Schema.String.annotate({ description: "Tag name as shown" }),
  tag: Schema.String.annotate({
    description: "Normalized tag as stored on notes",
  }),
  tone: ToneSchema.annotate({
    description: "Which of the eight tag colours the tag keeps",
  }),
});

export type TaxonomyEntry = typeof TaxonomyEntrySchema.Type;

export const planTaxonomy = (
  existing: readonly TaxonomyEntry[],
  submitted: readonly TagDefinition[]
): readonly TaxonomyEntry[] => {
  const known = new Map(existing.map((entry) => [entry.tag, entry.tone]));
  const slugs = submitted.map((tag) => normalizeTags([tag.name]).at(0) ?? "");
  const inUse = new Set<Tone>();

  for (const slug of slugs) {
    const tone = known.get(slug);

    if (tone !== undefined) {
      inUse.add(tone);
    }
  }

  const planned: TaxonomyEntry[] = [];
  let added = 0;

  for (const [index, definition] of submitted.entries()) {
    const tag = slugs[index] ?? "";
    const kept = known.get(tag);
    const free = TONES.find((tone) => !inUse.has(tone));
    const tone = kept ?? free ?? TONES[added % TONES.length] ?? TONES[0];

    if (kept === undefined) {
      inUse.add(tone);
      added += 1;
    }

    planned.push({
      description: definition.description,
      name: definition.name,
      tag,
      tone,
    });
  }

  return planned;
};
