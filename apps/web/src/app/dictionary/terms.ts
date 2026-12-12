import {
  MAX_DICTIONARY_TERM_LENGTH,
  MAX_DICTIONARY_TERMS,
} from "@fonoteka/core/contracts";
import { Data } from "effect";

import { t } from "../../client/i18n/messages.js";

export type Addition = Data.TaggedEnum<{
  Added: { readonly terms: readonly string[] };
  Refused: { readonly problem: string };
  Skipped: Record<never, never>;
}>;

export const addition = Data.taggedEnum<Addition>();

export const addTerm = (saved: readonly string[], term: string): Addition => {
  const trimmed = term.trim();

  if (trimmed === "") {
    return addition.Skipped();
  }

  if (saved.includes(trimmed)) {
    return addition.Refused({ problem: t.dictionary.alreadyThere(trimmed) });
  }

  if (trimmed.length > MAX_DICTIONARY_TERM_LENGTH) {
    return addition.Refused({
      problem: t.dictionary.tooLong(
        trimmed.slice(0, 24),
        MAX_DICTIONARY_TERM_LENGTH
      ),
    });
  }

  return saved.length >= MAX_DICTIONARY_TERMS
    ? addition.Refused({ problem: t.dictionary.full(MAX_DICTIONARY_TERMS) })
    : addition.Added({ terms: [...saved, trimmed] });
};

export const removeTerm = (saved: readonly string[], term: string) =>
  saved.filter((other) => other !== term);
