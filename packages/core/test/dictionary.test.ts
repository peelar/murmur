import { expect, it } from "@effect/vitest";
import { Effect, Option, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import {
  DictionarySchema,
  MAX_DICTIONARY_TERM_LENGTH,
  MAX_DICTIONARY_TERMS,
} from "../src/dictionary.js";

const Term = Schema.Literals([
  "Ignaś",
  " Ignaś",
  "Gabi",
  "Gabi ",
  "",
  "  ",
  "Pilarczyk",
  "x".repeat(MAX_DICTIONARY_TERM_LENGTH + 1),
]);

const accepts = (terms: readonly string[]) => {
  const trimmed = terms.map((term) => term.trim());

  return (
    trimmed.length <= MAX_DICTIONARY_TERMS &&
    trimmed.every(
      (term) => term !== "" && term.length <= MAX_DICTIONARY_TERM_LENGTH
    ) &&
    new Set(trimmed).size === trimmed.length
  );
};

it.effect.prop(
  "accepts a list exactly when its trimmed terms are nonempty, short, and distinct",
  { terms: Arbitrary.schema(Schema.Array(Term)) },
  ({ terms }) =>
    Effect.sync(() => {
      const decoded = Schema.decodeUnknownOption(DictionarySchema)(terms);

      expect(Option.isSome(decoded)).toBe(accepts(terms));

      if (Option.isSome(decoded)) {
        expect(decoded.value).toEqual(terms.map((term) => term.trim()));
      }
    })
);

it.effect("refuses more terms than a provider accepts", () =>
  Effect.sync(() => {
    const many = Array.from(
      { length: MAX_DICTIONARY_TERMS + 1 },
      (_, index) => `term ${index}`
    );

    expect(
      Option.isNone(Schema.decodeUnknownOption(DictionarySchema)(many))
    ).toBe(true);
  })
);
