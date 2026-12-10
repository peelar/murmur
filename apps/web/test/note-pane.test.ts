import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import {
  Dialog,
  DialogEvents,
  RadioGroup,
  RadioGroupEvents,
} from "effect/ui/kit";
import { Locator } from "effect/ui/testing";

import { MarkNoteOpened } from "../src/app/note-marks/mark-note-opened.js";
import { NotePaneEvents, NotePaneNoDeps } from "../src/app/note/note-pane.js";
import type { Session } from "../src/client/domain/session.js";
import { DeleteNote } from "../src/client/murmur-browser/commands/delete-note.js";
import { SetNoteVisibility } from "../src/client/murmur-browser/commands/set-note-visibility.js";
import { makeNote } from "./fixtures.js";

const alex: Session = {
  email: "alex@example.com",
  id: "alex",
  name: "Alex",
  role: "admin",
};

const sam: Session = {
  ...alex,
  email: "sam@example.com",
  id: "sam",
  name: "Sam",
  role: "member",
};

const note = makeNote(1, {
  ownerId: "alex",
  ownerName: "Alex",
  recordedAt: 1_765_000_000_000,
  tags: ["kids"],
  title: "Leo's first full sentence",
  transcript: "More blueberries please.",
});

const audience = HtmlLocator.role("radiogroup", {
  name: "Who can hear this note",
});

const samsNote = makeNote(2, {
  ownerId: "sam",
  ownerName: "Sam",
  recordedAt: 1_765_000_000_000,
  title: "Bedtime story",
});

const open = (viewer: Session, shown = note) =>
  Effect.gen(function* openPane() {
    const s = yield* HtmlScene.make(NotePaneNoDeps, {
      closeHref: "#/",
      noteId: shown.id,
      viewer,
    });

    return s
      .expectExact(MarkNoteOpened.make({ noteId: shown.id }))
      .resolve(MarkNoteOpened, Component.noop)
      .loaded("taxonomy", { tags: [] })
      .loaded("note", shown);
  });

describe("the note pane", () => {
  it.effect("lets the author choose who can hear the note", () =>
    Effect.gen(function* authorAudience() {
      const s = yield* open(alex);

      s.expect(
        HtmlLocator.role("heading", { name: "Leo's first full sentence" })
      )
        .toExist()
        .expect(HtmlLocator.role("radio", { name: "Anyone with the link" }))
        .toBeDisabled()
        .childEmit(
          RadioGroup,
          "audience",
          RadioGroupEvents.Picked({ value: "private" })
        )
        .expectExact(SetNoteVisibility);

      expect(s.pending[0]?.command.args).toEqual({
        params: { noteId: note.id },
        payload: { visibility: "private" },
      });

      s.resolve(SetNoteVisibility, { ...note, visibility: "private" });
    })
  );

  it.effect("shows someone else's note's audience without a control", () =>
    Effect.gen(function* readerAudience() {
      const s = yield* open(sam);

      s.expect(audience)
        .toBeAbsent()
        .expect(Locator.text("Family"))
        .toExist()
        .expect(HtmlLocator.role("button", { name: "Delete note" }))
        .toBeAbsent();
    })
  );

  it.effect(
    "lets an admin delete a shared note but not choose its audience",
    () =>
      Effect.gen(function* adminOnSamsNote() {
        const s = yield* open(alex, samsNote);

        s.expect(audience)
          .toBeAbsent()
          .expect(HtmlLocator.role("button", { name: "Delete note" }))
          .toExist();
      })
  );

  it.effect("deletes only after the confirmation, then tells the page", () =>
    Effect.gen(function* deleteNote() {
      const s = yield* open(alex);

      s.expect(HtmlLocator.role("button", { name: "Delete note" }))
        .toExist()
        .childEmit(
          Dialog,
          "delete",
          DialogEvents.RequestedOpen({ triggerId: null })
        )
        .expect(HtmlLocator.role("alertdialog", { name: "Delete this note?" }))
        .toExist()
        .expectNone()
        .click(HtmlLocator.role("button", { name: "Delete" }))
        .expectExact(DeleteNote)
        .resolve(DeleteNote, { deleted: true })
        .emitted(NotePaneEvents.Deleted());

      expect(s.pending).toEqual([]);
    })
  );
});
