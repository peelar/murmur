import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import { noteMarkdown, yamlString } from "../src/export-markdown.js";
import type { NoteProvenance } from "../src/note-provenance.js";
import { makeNote, readDocument, readYamlScalar } from "./export-fixtures.js";

const unknownProvenance: NoteProvenance = {
  classificationModel: null,
  correctionModel: null,
  editedAt: null,
  language: null,
  transcriptModel: null,
};

const Fragment = Schema.Literals([
  ":",
  ": ",
  '"',
  "'",
  " #",
  "#",
  "\n",
  "\r\n",
  "\t",
  "\\",
  "\\n",
  "---",
  "- ",
  "[",
  "{",
  "|",
  ">",
  "&",
  "*",
  "!",
  "%",
  "@",
  "`",
  "\u0000",
  "\u007F",
  "\u0085",
  "\u2028",
  "\u2029",
  "\uFEFF",
  "ż",
  "👨‍👩‍👧",
  "null",
  "~",
  "yes",
]);

const Hostile = Schema.Struct({
  fragments: Schema.Array(Fragment).check(Schema.isMaxLength(12)),
  free: Schema.String,
});

it.effect.prop(
  "writes any string as one line that reads back as the same string",
  { scenario: Arbitrary.schema(Hostile) },
  ({ scenario }) =>
    Effect.sync(() => {
      const value = [...scenario.fragments, scenario.free].join("");

      const written = yamlString(value);

      expect(written).not.toMatch(/[\p{Cc}\u2028\u2029\uFEFF]/u);
      expect(readYamlScalar(written)).toBe(value);
    })
);

it.effect(
  "keeps a title and names with colons, quotes, #, and newlines in the front matter",
  () =>
    Effect.sync(() => {
      const note = makeNote(1, {
        deviceName: 'Kitchen: "pi" #1\nsecond line',
        ownerName: "Zoë: the 'eldest' #kid",
        summary: "A short summary.",
        tags: ["family", "kids: #1"],
        title: 'Dinner: "who\'s cooking?" #family\nand: more',
        transcript: "First line.\n---\ntitle: not front matter",
        visibility: "private",
      });

      const document = readDocument(
        noteMarkdown({
          audioFile: "2026-12-10 0813 Dinner.wav",
          note,
          provenance: {
            classificationModel: "text:deepseek/flash: v4;typesafe/jev-1.14",
            correctionModel: "google/gemini #3",
            editedAt: 1_796_890_379_000,
            language: "pl",
            transcriptModel: 'Systran/faster-whisper-small: "int8"',
          },
        })
      );

      expect(Object.fromEntries(document.frontMatter)).toEqual({
        audience: "private",
        correction_model: "google/gemini #3",
        device: 'Kitchen: "pi" #1\nsecond line',
        duration_seconds: "11",
        id: note.id,
        language: "pl",
        recorded: "2026-12-10T08:13:00.000Z",
        recorded_by: "Zoë: the 'eldest' #kid",
        state: "ready",
        tags: ["family", "kids: #1"],
        title: 'Dinner: "who\'s cooking?" #family and: more',
        title_model: "deepseek/flash: v4",
        transcript_edited: "2026-12-10T08:12:59.000Z",
        transcript_model: 'Systran/faster-whisper-small: "int8"',
      });
      expect(document.body).toBe(
        [
          '\n# Dinner: "who\'s cooking?" #family and: more',
          "![[2026-12-10 0813 Dinner.wav]]",
          "## Summary",
          "A short summary.",
          "## Transcript",
          "First line.\n---\ntitle: not front matter\n",
        ].join("\n\n")
      );
    })
);

it.effect(
  "writes a note that has only its recording, under the title the app shows",
  () =>
    Effect.sync(() => {
      const document = readDocument(
        noteMarkdown({
          audioFile: "2026-12-10 0813 Recording.wav",
          note: makeNote(1, {
            durationMs: null,
            state: "failed",
            title: null,
            transcript: null,
          }),
          provenance: {
            ...unknownProvenance,
            classificationModel: "text:deepseek/flash",
          },
        })
      );

      expect([...document.frontMatter.keys()]).toEqual([
        "id",
        "title",
        "recorded",
        "audience",
        "state",
        "tags",
      ]);
      expect(document.frontMatter.get("state")).toBe("failed");
      expect(document.frontMatter.get("tags")).toEqual([]);
      expect(document.body).toBe(
        "\n# Recording\n\n![[2026-12-10 0813 Recording.wav]]\n"
      );
    })
);

it.effect("titles a note without a generated title by its first sentence", () =>
  Effect.sync(() => {
    const document = readDocument(
      noteMarkdown({
        audioFile: "a.wav",
        note: makeNote(1, {
          title: "",
          transcript: "Ask not what your country can do for you. Ask more.",
        }),
        provenance: { ...unknownProvenance, transcriptModel: "whisper-1" },
      })
    );

    expect(document.frontMatter.get("title")).toBe(
      "Ask not what your country can do for you."
    );
    expect(document.frontMatter.get("transcript_model")).toBe("whisper-1");
    expect(document.frontMatter.has("title_model")).toBe(false);
  })
);
