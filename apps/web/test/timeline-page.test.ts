import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { Router } from "effect/ui";
import { HtmlMount } from "effect/ui/html";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Menu, MenuEvents, RadioGroup, RadioGroupEvents } from "effect/ui/kit";
import { Locator } from "effect/ui/testing";

import { NotePane, NotePaneEvents } from "../src/app/note/note-pane.js";
import {
  ALL_TAGS,
  TimelinePageNoDeps,
} from "../src/app/pages/timeline-page.js";
import { AppRoute } from "../src/app/routes.js";
import type { Show } from "../src/app/routes.js";
import type { Note } from "../src/client/domain/note.js";
import type { Session } from "../src/client/domain/session.js";
import { makeNote } from "./fixtures.js";

const viewer: Session = {
  email: "alex@example.com",
  id: "alex",
  name: "Alex",
  role: "admin",
};

const DAY = 86_400_000;

const notes = Array.from({ length: 6 }, (_, index) =>
  makeNote(index + 1, {
    ownerId: index % 2 === 0 ? "alex" : "sam",
    ownerName: index % 2 === 0 ? "Alex" : "Sam",
    receivedAt: 1_765_000_000_000 - index * DAY,
    recordedAt: 1_765_000_000_000 - index * DAY,
    title: `Note ${index + 1}`,
    visibility: index === 0 ? "workspace" : "private",
  })
);

const noteAt = (index: number) => {
  const found = notes[index];

  if (found === undefined) {
    throw new Error(`The fixture has no note ${index}.`);
  }

  return found;
};

const page = (items: readonly Note[], last: boolean) => ({
  next: last
    ? null
    : {
        id: items.at(-1)?.id ?? noteAt(0).id,
        receivedAt: items.at(-1)?.receivedAt ?? 0,
      },
  notes: items,
});

const rowTitles = Locator.className("row-title-text");

const taxonomy = {
  tags: [
    { description: "", name: "family", tag: "family", tone: "1" as const },
    { description: "", name: "kids", tag: "kids", tone: "2" as const },
    { description: "", name: "ideas", tag: "ideas", tone: "3" as const },
  ],
};

const tagsPill = Locator.className("tags-pill");

const tagItem = (name: string) =>
  HtmlLocator.role("menuitemcheckbox", { name });

const start = (
  search: {
    readonly by?: string;
    readonly q?: string;
    readonly show?: Show;
    readonly tag?: readonly string[];
  } = {}
) =>
  HtmlScene.make(TimelinePageNoDeps, {
    route: AppRoute.Home({ search: { show: "all", tag: [], ...search } }),
    viewer,
  });

describe("the timeline", () => {
  it.effect(
    "keeps loading older pages while the end of the list is on screen",
    () =>
      Effect.gen(function* loadsWhileVisible() {
        const s = yield* start({ show: "shared" });

        s.loaded("marks", { opened: [], since: 0 })
          .loaded("taxonomy", { tags: [] })
          .loaded("pages", [page(notes.slice(0, 2), false)])
          .mounted(HtmlMount.OnScreen, true)
          .loadedMore("pages", page(notes.slice(2, 4), false))
          .mounted(HtmlMount.OnScreen, true)
          .loadedMore("pages", page(notes.slice(4, 6), true))
          .mounted(HtmlMount.OnScreen, true)
          .expectNone()
          .expect(rowTitles)
          .toHaveCount(1);
      })
  );

  it.effect("stops loading once the end of the list scrolls away", () =>
    Effect.gen(function* stopsWhenHidden() {
      const s = yield* start();

      s.loaded("marks", { opened: [], since: 0 })
        .loaded("taxonomy", { tags: [] })
        .loaded("pages", [page(notes.slice(0, 2), false)])
        .mounted(HtmlMount.OnScreen, true)
        .mounted(HtmlMount.OnScreen, false)
        .loadedMore("pages", page(notes.slice(2, 4), false))
        .mounted(HtmlMount.OnScreen, false)
        .expectNone()
        .expect(rowTitles)
        .toHaveCount(4);
    })
  );

  it.effect("searches instead of paging while there is a query", () =>
    Effect.gen(function* searches() {
      const s = yield* start({ q: "  blueberries " });

      s.loaded("marks", { opened: [], since: 0 })
        .loaded("taxonomy", { tags: [] })
        .loaded("search", { notes: [noteAt(0)] })
        .expectNone()
        .expect(rowTitles)
        .toHaveText("Note 1");
    })
  );

  it.effect("marks a note that arrived since the first visit", () =>
    Effect.gen(function* marksNew() {
      const s = yield* start();

      s.loaded("marks", { opened: [noteAt(1).id], since: noteAt(2).receivedAt })
        .loaded("taxonomy", { tags: [] })
        .loaded("pages", [page(notes, true)])
        .mounted(HtmlMount.OnScreen, false)
        .expect(HtmlLocator.role("img", { name: "New" }))
        .toHaveCount(1);
    })
  );

  it.effect("names a single picked tag and counts several", () =>
    Effect.gen(function* summarisesTags() {
      const one = yield* start({ tag: ["kids"] });

      one
        .loaded("marks", { opened: [], since: 0 })
        .loaded("taxonomy", taxonomy)
        .loaded("pages", [page(notes, true)])
        .mounted(HtmlMount.OnScreen, false)
        .expect(tagsPill)
        .toHaveText("kids")
        .expect(tagsPill)
        .toHaveAccessibleName("Tags, 1 selected");

      const three = yield* start({ tag: ["kids", "family", "ideas"] });

      three
        .loaded("marks", { opened: [], since: 0 })
        .loaded("taxonomy", taxonomy)
        .loaded("pages", [page(notes, true)])
        .mounted(HtmlMount.OnScreen, false)
        .expect(tagsPill)
        .toHaveText("3 tags")
        .expect(tagsPill)
        .toHaveAccessibleName("Tags, 3 selected");
    })
  );

  it.effect("toggles tags from the menu and keeps it open", () =>
    Effect.gen(function* togglesTags() {
      const s = yield* start({ tag: ["kids"] });

      s.loaded("marks", { opened: [], since: 0 })
        .loaded("taxonomy", taxonomy)
        .loaded("pages", [page(notes, true)])
        .mounted(HtmlMount.OnScreen, false)
        .childEmit(
          Menu,
          "tags",
          MenuEvents.RequestedOpen({ reason: "trigger-press", triggerId: null })
        )
        .expect(tagItem("kids"))
        .toHaveAttribute("aria-checked", "true")
        .expect(tagItem("family"))
        .toHaveAttribute("aria-checked", "false")
        .childEmit(
          Menu,
          "tags",
          MenuEvents.Picked({ checked: true, value: "family" })
        )
        .expectExact(Router.PatchSearch);

      expect(s.pending[0]?.command.args).toMatchObject({
        patch: {
          tag: ["kids", "family"],
        },
      });

      s.resolve(Router.PatchSearch, "navigated")
        .expect(HtmlLocator.role("menu"))
        .toExist()
        .childEmit(
          Menu,
          "tags",
          MenuEvents.Picked({ checked: false, value: "kids" })
        )
        .expectExact(Router.PatchSearch);

      expect(s.pending[0]?.command.args).toMatchObject({ patch: { tag: [] } });

      s.resolve(Router.PatchSearch, "navigated")
        .childEmit(Menu, "tags", MenuEvents.Picked({ value: ALL_TAGS }))
        .expectExact(Router.PatchSearch);

      expect(s.pending[0]?.command.args).toMatchObject({ patch: { tag: [] } });

      s.resolve(Router.PatchSearch, "navigated");
    })
  );

  it.effect("offers to clear the filters when they hide every note", () =>
    Effect.gen(function* clearsFilters() {
      const s = yield* start({ by: "sam", show: "shared" });

      s.loaded("marks", { opened: [], since: 0 })
        .loaded("taxonomy", taxonomy)
        .loaded("pages", [page(notes, true)])
        .mounted(HtmlMount.OnScreen, false)
        .expect(rowTitles)
        .toHaveCount(0)
        .click(HtmlLocator.role("button", { name: "Clear filters" }))
        .expectExact(Router.PatchSearch);

      expect(s.pending[0]?.command.args).toMatchObject({
        patch: {
          by: undefined,
          show: "all",
          tag: [],
        },
      });

      s.resolve(Router.PatchSearch, "navigated");
    })
  );

  it.effect(
    "keeps the open note in a filtered timeline after its sharing changes until the filter changes",
    () =>
      Effect.gen(function* keepsEditedNote() {
        const openNote = noteAt(0);

        const s = yield* HtmlScene.make(TimelinePageNoDeps, {
          route: AppRoute.Note({
            params: { noteId: openNote.id },
            search: { show: "shared", tag: [] },
          }),
          viewer,
        });

        const updatedNotes = notes.map((note) =>
          note.id === openNote.id
            ? { ...note, visibility: "private" as const }
            : note
        );

        s.loaded("marks", { opened: [], since: 0 })
          .loaded("taxonomy", taxonomy)
          .loaded("pages", [page(notes, true)])
          .mounted(HtmlMount.OnScreen, false)
          .expect(rowTitles)
          .toHaveText("Note 1")
          .childEmit(
            NotePane,
            openNote.id,
            NotePaneEvents.ChangedVisibility({ noteId: openNote.id })
          )
          .loaded("pages", [page(updatedNotes, true)])
          .expect(rowTitles)
          .toHaveText("Note 1")
          .childEmit(
            RadioGroup,
            "show",
            RadioGroupEvents.Picked({ value: "shared" })
          )
          .expectExact(Router.PatchSearch)
          .resolve(Router.PatchSearch, "navigated")
          .mounted(HtmlMount.OnScreen, false)
          .expect(rowTitles)
          .toHaveCount(0);
      })
  );
});
