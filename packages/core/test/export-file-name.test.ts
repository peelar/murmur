import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import {
  exportFileNames,
  fileTitle,
  MAX_FILE_TITLE_BYTES,
} from "../src/export-file-name.js";
import { EpochMillis, NoteIdSchema } from "../src/note.js";

const noteId = (index: number) =>
  Schema.decodeSync(NoteIdSchema)(
    `0199a3b2-6f1e-7c3d-8a4b-${String(index).padStart(12, "0")}`
  );

const Fragment = Schema.Literals([
  "/",
  "\\",
  ":",
  '"',
  "<",
  ">",
  "|",
  "?",
  "*",
  "#",
  "^",
  "[",
  "]",
  "\n",
  "\r\n",
  "\t",
  "\u0000",
  "\u007F",
  "\uD800",
  ".",
  "..",
  " ",
  "CON",
  "Zażółć gęślą jaźń",
  "e\u0301",
  "日本語のメモ",
  "👨‍👩‍👧",
  "x".repeat(70),
]);

const TitleScenario = Schema.Struct({
  fragments: Schema.Array(Fragment).check(Schema.isMaxLength(12)),
  free: Schema.String,
  recordedAt: EpochMillis,
  repeats: Schema.Int.check(Schema.isBetween({ maximum: 40, minimum: 1 })),
});

const titleOf = (scenario: typeof TitleScenario.Type) =>
  [...scenario.fragments, scenario.free].join("").repeat(scenario.repeats);

const REFUSED_SOMEWHERE = /[\p{Cc}<>:"/\\|?*]/u;

const LONE_SURROGATE = /\p{Cs}/u;

const MAX_FILE_NAME_BYTES = 255;

const utf8Bytes = (text: string) => new TextEncoder().encode(text).byteLength;

it.effect.prop(
  "names every note with one path segment that Windows, macOS, and Linux accept",
  { scenario: Arbitrary.schema(TitleScenario) },
  ({ scenario }) =>
    Effect.sync(() => {
      const title = titleOf(scenario);

      const names = exportFileNames({
        id: noteId(1),
        recordedAt: scenario.recordedAt,
        title,
        transcript: null,
      });

      expect(names.folder).toMatch(/^\d{4,6}$/u);
      expect(utf8Bytes(fileTitle(title))).toBeLessThanOrEqual(
        MAX_FILE_TITLE_BYTES
      );

      for (const stem of names.stems) {
        expect(stem).toMatch(/^\d{4,6}-\d{2}-\d{2} \d{4} \S/u);
        expect(stem).not.toMatch(REFUSED_SOMEWHERE);
        expect(stem).not.toMatch(LONE_SURROGATE);
        expect(stem).not.toMatch(/[\s.]$/u);
        expect(utf8Bytes(`${stem}.wav`)).toBeLessThanOrEqual(
          MAX_FILE_NAME_BYTES
        );
      }
    })
);

it.effect.prop(
  "gives a title that survives a wiki link: no #, ^, [, ], or |",
  { scenario: Arbitrary.schema(TitleScenario) },
  ({ scenario }) =>
    Effect.sync(() => {
      const safe = fileTitle(titleOf(scenario));

      expect(safe).not.toMatch(/[#^[\]|]/u);
      expect(safe).not.toMatch(/^\./u);
      expect(safe).not.toBe("");
    })
);

it.effect.prop(
  "offers two notes with one title and minute a name only that note can have",
  { scenario: Arbitrary.schema(TitleScenario) },
  ({ scenario }) =>
    Effect.sync(() => {
      const shared = {
        recordedAt: scenario.recordedAt,
        title: scenario.fragments.join(""),
        transcript: scenario.free,
      };

      const first = exportFileNames({ ...shared, id: noteId(1) });
      const second = exportFileNames({ ...shared, id: noteId(2) });

      expect(first.stems[0]).toBe(second.stems[0]);
      expect(first.stems[1]).not.toBe(second.stems[1]);
      expect(first.stems[2]).not.toBe(second.stems[2]);
      expect(new Set(first.stems).size).toBe(3);
    })
);

it.effect("keeps letters outside ASCII and drops only what breaks a path", () =>
  Effect.sync(() => {
    expect(fileTitle("Zażółć gęślą jaźń: część 1/2")).toBe(
      "Zażółć gęślą jaźń część 1 2"
    );
    expect(fileTitle("Leo's first full sentence.")).toBe(
      "Leo's first full sentence"
    );
    expect(fileTitle("..\\..\\secrets")).toBe("secrets");
    expect(fileTitle(" \n ")).toBe("Recording");
  })
);

it.effect("cuts a long title at a whole character within the cap", () =>
  Effect.sync(() => {
    expect(fileTitle("ż".repeat(500))).toBe("ż".repeat(60));
    expect(fileTitle(`${"a".repeat(119)}ż`)).toBe("a".repeat(119));
    expect(fileTitle(`${"a".repeat(118)} . tail`)).toBe("a".repeat(118));
  })
);

it.effect("names a note by its recording minute in UTC, then its title", () =>
  Effect.sync(() => {
    const names = exportFileNames({
      id: noteId(7),
      recordedAt: 1_796_890_379_000,
      title: "Leo's first full sentence",
      transcript: "ignored when a title exists",
    });

    expect(names.folder).toBe("2026");
    expect(names.stems).toEqual([
      "2026-12-10 0812 Leo's first full sentence",
      "2026-12-10 0812 Leo's first full sentence (00000007)",
      "2026-12-10 0812 Leo's first full sentence (0199a3b2-6f1e-7c3d-8a4b-000000000007)",
    ]);
  })
);
