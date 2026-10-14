import { Array as Arr } from "effect";

export const MAX_TAGS = 8;

const MAX_TAG_LENGTH = 32;

const clean = (tag: string) =>
  tag
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "")
    .slice(0, MAX_TAG_LENGTH);

export const normalizeTags = (tags: readonly string[]): readonly string[] =>
  Arr.take(
    Arr.dedupe(
      tags.flatMap((tag) => {
        const cleaned = clean(tag);

        return cleaned === "" ? [] : [cleaned];
      })
    ),
    MAX_TAGS
  );
