import { normalizeTags } from "@murmur/core";
import type { TaxonomyEntry } from "@murmur/core";
import { Schema } from "effect";

export const TagDefinitionsSchema = Schema.NonEmptyArray(
  Schema.Struct({
    description: Schema.Trim.check(Schema.isNonEmpty()),
    name: Schema.Trim.check(Schema.isNonEmpty()),
  })
).check(
  Schema.makeFilter((tags) => {
    const names = tags.flatMap((tag) => normalizeTags([tag.name]));

    return names.length === tags.length && new Set(names).size === tags.length
      ? undefined
      : "Tag names must produce distinct, nonempty normalized tags";
  })
);

export type TagDefinitions = typeof TagDefinitionsSchema.Type;

export const taxonomyOf = (tags: TagDefinitions): readonly TaxonomyEntry[] =>
  tags.flatMap((tag) =>
    normalizeTags([tag.name]).map((normalized) => ({
      description: tag.description,
      name: tag.name,
      tag: normalized,
    }))
  );
