import { describe, expect, it } from "@effect/vitest";
import {
  Forbidden,
  MAX_DICTIONARY_TERM_LENGTH,
  MAX_DICTIONARY_TERMS,
} from "@fonoteka/core/contracts";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";

import { addition, addTerm, removeTerm } from "../src/app/dictionary/terms.js";
import { DictionarySettingsNoDeps } from "../src/app/settings/dictionary-settings.js";
import { SetDictionary } from "../src/client/fonoteka-admin/commands/set-dictionary.js";
import { SetWorkspaceSettings } from "../src/client/fonoteka-admin/commands/set-workspace-settings.js";

const newTerm = HtmlLocator.role("textbox", { name: "New term" });

const add = HtmlLocator.role("button", { name: "Add" });

const terms = HtmlLocator.role("list", { name: "Dictionary terms" });

const form = Locator.tag("form");

const GEMINI = {
  correctTranscripts: true,
  correctorModel: "google/gemini-3.6-flash",
} as const;

const open = (
  saved: readonly string[],
  settings: {
    readonly correctTranscripts: boolean;
    readonly correctorModel: string | null;
  } = GEMINI
) =>
  Effect.gen(function* openPage() {
    const s = yield* HtmlScene.make(DictionarySettingsNoDeps, {});

    return s
      .loaded("dictionary", { terms: saved })
      .loaded("settings", settings);
  });

const correction = HtmlLocator.role("checkbox", {
  name: "Fix dictionary words with AI after each transcription",
});

describe("the dictionary settings", () => {
  it.effect("lists each saved term on its own", () =>
    Effect.gen(function* listsTerms() {
      const s = yield* open(["Ignaś", "Pilarczyk"]);

      s.expect(terms)
        .toHaveText(/Ignaś.*Pilarczyk/u)
        .expect(HtmlLocator.role("button", { name: "Remove “Ignaś”" }))
        .toBeDisabled(false)
        .expect(add)
        .toBeDisabled();
    })
  );

  it.effect("adds one trimmed term to the end and clears the field", () =>
    Effect.gen(function* addsTerm() {
      const s = yield* open(["Ignaś"]);

      s.type(newTerm, "  żłobek ").submit(form).expectExact(SetDictionary);

      expect(s.pending[0]?.command.args).toEqual({
        payload: { terms: ["Ignaś", "żłobek"] },
      });

      s.resolve(SetDictionary, { terms: ["Ignaś", "żłobek"] })
        .expect(newTerm)
        .toHaveValue("");
    })
  );

  it.effect("removes only the term whose button was pressed", () =>
    Effect.gen(function* removesTerm() {
      const s = yield* open(["Ignaś", "Gabi", "żłobek"]);

      s.click(
        HtmlLocator.role("button", { name: "Remove “Gabi”" })
      ).expectExact(SetDictionary);

      expect(s.pending[0]?.command.args).toEqual({
        payload: { terms: ["Ignaś", "żłobek"] },
      });

      s.resolve(SetDictionary, { terms: ["Ignaś", "żłobek"] });
    })
  );

  it.effect("refuses a term already there, says so, and keeps it typed", () =>
    Effect.gen(function* refusesRepeat() {
      const s = yield* open(["Ignaś"]);

      s.type(newTerm, "Ignaś")
        .submit(form)
        .expectNone()
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/already in the dictionary/u)
        .expect(newTerm)
        .toHaveValue("Ignaś");
    })
  );

  it.effect("keeps the typed term when saving fails", () =>
    Effect.gen(function* keepsOnFailure() {
      const s = yield* open([]);

      s.type(newTerm, "Gabi")
        .submit(form)
        .fail(SetDictionary, new Forbidden({ reason: "Only admins." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/wasn't saved/u)
        .expect(newTerm)
        .toHaveValue("Gabi");
    })
  );

  it.effect("turns transcript correction off and names the model", () =>
    Effect.gen(function* togglesCorrection() {
      const s = yield* open(["Ignaś"]);

      s.expect(correction)
        .toBeChecked()
        .expect(Locator.text("google/gemini-3.6-flash rewrites"))
        .toExist()
        .change(correction, { checked: false })
        .expectExact(SetWorkspaceSettings);

      expect(s.pending[0]?.command.args).toEqual({
        payload: { correctTranscripts: false },
      });

      s.resolve(SetWorkspaceSettings, {
        correctTranscripts: false,
        correctorModel: "google/gemini-3.6-flash",
      });
    })
  );

  it.effect("disables correction when the server has no correction model", () =>
    Effect.gen(function* unavailable() {
      const s = yield* open(["Ignaś"], {
        correctTranscripts: true,
        correctorModel: null,
      });

      s.expect(correction)
        .toBeDisabled()
        .expect(correction)
        .toBeChecked(false)
        .expect(Locator.text("FONOTEKA_CORRECTOR_API_KEY"))
        .toExist();
    })
  );

  it.effect("tells a member the dictionary is for admins", () =>
    Effect.gen(function* member() {
      const s = yield* HtmlScene.make(DictionarySettingsNoDeps, {});

      s.loadFailed(
        "dictionary",
        new Forbidden({ reason: "Only admins can do that." })
      )
        .loadFailed(
          "settings",
          new Forbidden({ reason: "Only admins can do that." })
        )
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/Only admins/u);
    })
  );
});

const Word = Schema.Literals(["Ignaś", "Gabi", "żłobek", "Pilarczyk", "Ola"]);

const Typed = Schema.Literals([
  "Ignaś",
  " Gabi ",
  "",
  "   ",
  "Nowak",
  "x".repeat(MAX_DICTIONARY_TERM_LENGTH + 1),
]);

it.effect.prop(
  "adding keeps the list distinct and within limits, and removing undoes it",
  {
    saved: Arbitrary.schema(Schema.Array(Word)),
    typed: Arbitrary.schema(Typed),
  },
  ({ saved, typed }) =>
    Effect.sync(() => {
      const distinct: readonly string[] = [...new Set(saved)];
      const added = addTerm(distinct, typed);
      const trimmed = typed.trim();

      addition.$match(added, {
        Added: ({ terms: next }) => {
          expect(next).toEqual([...distinct, trimmed]);
          expect(new Set(next).size).toBe(next.length);
          expect(next.length).toBeLessThanOrEqual(MAX_DICTIONARY_TERMS);
          expect(removeTerm(next, trimmed)).toEqual(distinct);
        },
        Refused: () => {
          expect(
            distinct.includes(trimmed) ||
              trimmed.length > MAX_DICTIONARY_TERM_LENGTH
          ).toBe(true);
        },
        Skipped: () => {
          expect(trimmed).toBe("");
        },
      });
    })
);

it.effect("refuses a new term once the dictionary is full", () =>
  Effect.sync(() => {
    const full: string[] = Array.from(
      { length: MAX_DICTIONARY_TERMS },
      (_, i) => `t${i}`
    );

    expect(addition.$is("Refused")(addTerm(full, "one more"))).toBe(true);
  })
);
