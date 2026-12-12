import { describe, expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import {
  LOCALES,
  LocaleSchema,
  resolveLocale,
} from "../src/client/i18n/locale.js";
import { CATALOGS } from "../src/client/i18n/messages.js";

const Language = Schema.Literals([
  "en",
  "en-US",
  "pl",
  "pl-PL",
  "PL",
  "de-DE",
  "fr",
  "",
]);

describe("choosing a language", () => {
  it.effect.prop(
    "always lands on a language Fonoteka has, and a saved choice wins",
    {
      chosen: Schema.NullOr(LocaleSchema),
      preferred: Schema.Array(Language),
    },
    ({ chosen, preferred }) =>
      Effect.sync(() => {
        const picked = resolveLocale(chosen, preferred);

        expect(LOCALES).toContain(picked);

        if (chosen !== null) {
          expect(picked).toBe(chosen);
        }
      })
  );

  it.effect("follows the first browser language Fonoteka has", () =>
    Effect.sync(() => {
      expect(resolveLocale(null, ["de-DE", "pl-PL", "en-US"])).toBe("pl");
      expect(resolveLocale(null, ["en-US", "pl"])).toBe("en");
      expect(resolveLocale(null, ["de-DE", "fr"])).toBe("en");
      expect(resolveLocale("garbage", ["PL"])).toBe("pl");
    })
  );
});

describe("Polish counts", () => {
  it.effect("uses the grammatical form each number takes", () =>
    Effect.sync(() => {
      const { tagsCount } = CATALOGS.pl.timeline;

      expect([1, 2, 4, 5, 12, 21, 22, 25].map(tagsCount)).toEqual([
        "1 tag",
        "2 tagi",
        "4 tagi",
        "5 tagów",
        "12 tagów",
        "21 tagów",
        "22 tagi",
        "25 tagów",
      ]);
      expect(CATALOGS.pl.auth.passwordHint(12)).toBe("Co najmniej 12 znaków.");
    })
  );

  it.effect("names how many years ago a note was recorded", () =>
    Effect.sync(() => {
      expect([1, 2, 4, 5, 12, 22, 25].map(CATALOGS.pl.feed.yearsAgo)).toEqual([
        "Dokładnie rok temu",
        "Dokładnie dwa lata temu",
        "Dokładnie cztery lata temu",
        "Dokładnie pięć lat temu",
        "Dokładnie 12 lat temu",
        "Dokładnie 22 lata temu",
        "Dokładnie 25 lat temu",
      ]);
      expect([1, 3, 11].map(CATALOGS.en.feed.yearsAgo)).toEqual([
        "A year ago today",
        "Three years ago today",
        "11 years ago today",
      ]);
    })
  );
});
