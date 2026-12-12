import { expect, it } from "@effect/vitest";
import { noteTitle } from "@fonoteka/core";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import { headingOf } from "../src/app/lib/notes.js";
import { makeNote } from "./fixtures.js";

const Fragment = Schema.Literals([
  "Ask not what your country can do for you",
  "what, you; can: do",
  ". ",
  "! ",
  "? ",
  "… ",
  ".",
  "\n",
  "\n\n",
  "  ",
  ", ",
  "Zażółć gęślą jaźń",
  "word ",
]);

const Text = Schema.Array(Fragment).check(Schema.isMaxLength(12));

const Scenario = Schema.Struct({
  title: Schema.NullOr(Text),
  transcript: Schema.NullOr(Text),
});

const join = (fragments: typeof Text.Type | null) =>
  fragments === null ? null : fragments.join("");

it.effect.prop(
  "the vault export titles a note exactly as the timeline does",
  { scenario: Arbitrary.schema(Scenario) },
  ({ scenario }) =>
    Effect.sync(() => {
      const note = makeNote(1, {
        recordedAt: 1_796_890_320_000,
        title: join(scenario.title),
        transcript: join(scenario.transcript),
      });

      expect(noteTitle(note)).toBe(headingOf(note).title);
    })
);
