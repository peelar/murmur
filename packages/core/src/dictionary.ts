import { Schema } from "effect";

export const MAX_DICTIONARY_TERMS = 100;

export const MAX_DICTIONARY_TERM_LENGTH = 100;

export const DictionaryTermSchema = Schema.Trim.check(
  Schema.isNonEmpty(),
  Schema.isMaxLength(MAX_DICTIONARY_TERM_LENGTH)
).annotate({
  description:
    "A name, word, or phrase spelled the way transcripts should spell it",
});

export const DictionarySchema = Schema.Array(DictionaryTermSchema).check(
  Schema.isMaxLength(MAX_DICTIONARY_TERMS),
  Schema.makeFilter((terms) =>
    new Set(terms).size === terms.length
      ? undefined
      : "Each dictionary term must appear once"
  )
);

export type Dictionary = typeof DictionarySchema.Type;
