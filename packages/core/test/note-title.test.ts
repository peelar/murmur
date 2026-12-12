import { expect, it } from "@effect/vitest";
import { Effect } from "effect";

import { noteTitle } from "../src/note-title.js";

it.effect("shows the generated title when there is one", () =>
  Effect.sync(() => {
    expect(
      noteTitle({ title: "  Tomato\nplanting ", transcript: "Other words." })
    ).toBe("Tomato planting");
  })
);

it.effect("falls back to the transcript's opening sentence", () =>
  Effect.sync(() => {
    expect(
      noteTitle({
        title: "",
        transcript: "Plant the tomatoes today. Then water them.",
      })
    ).toBe("Plant the tomatoes today.");
  })
);

it.effect("cuts a long opening sentence at a word and marks the cut", () =>
  Effect.sync(() => {
    const title = noteTitle({
      title: null,
      transcript: `${"remember the long list of things, ".repeat(5)}and stop`,
    });

    expect(title.length).toBeLessThanOrEqual(81);
    expect(title).toMatch(/[^\s,;:]…$/u);
    expect(title.startsWith("remember the long list of things")).toBe(true);
  })
);

it.effect("calls a note without words Recording", () =>
  Effect.sync(() => {
    expect(noteTitle({ title: null, transcript: null })).toBe("Recording");
    expect(noteTitle({ title: " ", transcript: " \n" })).toBe("Recording");
  })
);
