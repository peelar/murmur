import {
  MAX_DICTIONARY_TERM_LENGTH,
  MAX_DICTIONARY_TERMS,
} from "@murmur/core/contracts";

import { t } from "../../client/i18n/messages.js";

export const termsFromText = (text: string): readonly string[] => [
  ...new Set(
    text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "")
  ),
];

export const textFromTerms = (terms: readonly string[]) => terms.join("\n");

export const termsProblem = (terms: readonly string[]): string | null => {
  if (terms.length > MAX_DICTIONARY_TERMS) {
    return t.dictionary.tooMany(
      MAX_DICTIONARY_TERMS,
      terms.length - MAX_DICTIONARY_TERMS
    );
  }

  const long = terms.find((term) => term.length > MAX_DICTIONARY_TERM_LENGTH);

  return long === undefined
    ? null
    : t.dictionary.tooLong(long.slice(0, 24), MAX_DICTIONARY_TERM_LENGTH);
};
