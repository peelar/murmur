import {
  MAX_DICTIONARY_TERM_LENGTH,
  MAX_DICTIONARY_TERMS,
} from "@murmur/core/contracts";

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
    return `The dictionary holds up to ${String(MAX_DICTIONARY_TERMS)} terms. Remove ${String(terms.length - MAX_DICTIONARY_TERMS)}.`;
  }

  const long = terms.find((term) => term.length > MAX_DICTIONARY_TERM_LENGTH);

  return long === undefined
    ? null
    : `Shorten “${long.slice(0, 24)}…” to ${String(MAX_DICTIONARY_TERM_LENGTH)} characters or fewer.`;
};
