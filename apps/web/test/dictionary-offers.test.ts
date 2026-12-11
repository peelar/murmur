import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import { dictionaryOffers } from "../src/app/note/dictionary-offers.js";

it.effect("offers the word that replaced a misheard one", () =>
  Effect.sync(() => {
    expect(
      dictionaryOffers(
        "Nie pamiętał bezry. Jakie to słodkie.",
        "Nie pamiętał Ezry. Jakie to słodkie.",
        ["Ignaś"]
      )
    ).toEqual(["Ezry"]);
  })
);

it.effect(
  "offers nothing for added sentences, punctuation, or known words",
  () =>
    Effect.sync(() => {
      const before = "Ignasz zapytał, kto to.";

      expect(
        dictionaryOffers(before, `${before} Potem poszedł spać.`, [])
      ).toEqual([]);
      expect(dictionaryOffers(before, "Ignasz zapytał: kto to?", [])).toEqual(
        []
      );
      expect(
        dictionaryOffers(before, "Ignaś zapytał, kto to.", ["Ignaś"])
      ).toEqual([]);
      expect(dictionaryOffers(before, "Ignasz zapytał, to kto.", [])).toEqual(
        []
      );
    })
);

const Word = Schema.Literals([
  "Ignaś",
  "Ignasz",
  "Ezry",
  "bezry",
  "kto",
  "to",
  "12",
]);

it.effect.prop(
  "offers at most three new words from the correction, none already known",
  {
    after: Arbitrary.schema(Schema.Array(Word)),
    before: Arbitrary.schema(Schema.Array(Word)),
    dictionary: Arbitrary.schema(Schema.Array(Word)),
  },
  ({ after, before, dictionary }) =>
    Effect.sync(() => {
      const offers = dictionaryOffers(
        before.join(" "),
        after.join(" "),
        dictionary
      );

      expect(offers.length).toBeLessThanOrEqual(3);
      expect(new Set(offers).size).toBe(offers.length);

      for (const offer of offers) {
        expect(after).toContain(offer);
        expect(before).not.toContain(offer);
        expect(dictionary).not.toContain(offer);
        expect(offer).not.toBe("12");
      }
    })
);
