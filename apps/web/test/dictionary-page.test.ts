import { describe, expect, it } from "@effect/vitest";
import { Forbidden } from "@murmur/core/contracts";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";

import {
  termsFromText,
  termsProblem,
  textFromTerms,
} from "../src/app/dictionary/terms.js";
import { DictionaryPageNoDeps } from "../src/app/pages/dictionary-page.js";
import { SetDictionary } from "../src/client/murmur-admin/commands/set-dictionary.js";

const terms = HtmlLocator.role("textbox", { name: "Dictionary terms" });

const save = HtmlLocator.role("button", { name: "Save" });

const form = Locator.tag("form");

const open = (saved: readonly string[]) =>
  Effect.gen(function* openPage() {
    const s = yield* HtmlScene.make(DictionaryPageNoDeps, {});

    return s.loaded("dictionary", { terms: saved });
  });

describe("the dictionary page", () => {
  it.effect("shows the saved terms one per line, with nothing to save", () =>
    Effect.gen(function* showsSaved() {
      const s = yield* open(["Ignaś", "Pilarczyk"]);

      s.expect(terms)
        .toHaveValue("Ignaś\nPilarczyk")
        .expect(save)
        .toBeDisabled();
    })
  );

  it.effect(
    "saves the edited lines trimmed, without blanks or repeats, and confirms",
    () =>
      Effect.gen(function* savesEdits() {
        const s = yield* open(["Ignaś"]);

        s.type(terms, "Ignaś\n  Gabi \n\nIgnaś\nżłobek")
          .expect(save)
          .toBeDisabled(false)
          .submit(form)
          .expectExact(SetDictionary);

        expect(s.pending[0]?.command.args).toEqual({
          payload: { terms: ["Ignaś", "Gabi", "żłobek"] },
        });

        s.resolve(SetDictionary, { terms: ["Ignaś", "Gabi", "żłobek"] })
          .expect(Locator.className("dictionary-status"))
          .toHaveText("Saved.")
          .expect(terms)
          .toHaveValue("Ignaś\nGabi\nżłobek")
          .expect(save)
          .toBeDisabled();
      })
  );

  it.effect("says why a list was refused and keeps the draft", () =>
    Effect.gen(function* refuses() {
      const s = yield* open([]);

      s.type(terms, "x".repeat(101))
        .submit(form)
        .expectNone()
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/Shorten/u)
        .expect(terms)
        .toHaveValue("x".repeat(101));
    })
  );

  it.effect("tells a member the dictionary is for admins", () =>
    Effect.gen(function* member() {
      const s = yield* HtmlScene.make(DictionaryPageNoDeps, {});

      s.loadFailed(
        "dictionary",
        new Forbidden({ reason: "Only admins can do that." })
      )
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/Only admins/u);
    })
  );
});

const Line = Schema.Literals(["Ignaś", " Ignaś ", "Gabi", "", "  ", "żłobek"]);

it.effect.prop(
  "reads lines as trimmed, distinct, nonblank terms in first-seen order",
  { lines: Arbitrary.schema(Schema.Array(Line)) },
  ({ lines }) =>
    Effect.sync(() => {
      const read = termsFromText(lines.join("\n"));
      const expected: string[] = [];

      for (const line of lines.map((value) => value.trim())) {
        if (line !== "" && !expected.includes(line)) {
          expected.push(line);
        }
      }

      expect(read).toEqual(expected);
      expect(termsFromText(textFromTerms(read))).toEqual(read);
      expect(termsProblem(read)).toBeNull();
    })
);
