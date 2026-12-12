import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect } from "effect";
import { Component, Router } from "effect/ui";
import { HtmlMount } from "effect/ui/html";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Menu, MenuEvents, RadioGroup, RadioGroupEvents } from "effect/ui/kit";
import { Locator } from "effect/ui/testing";

import { MarkNoteOpened } from "../src/app/note-marks/mark-note-opened.js";
import { AttachAudio, AudioReport } from "../src/app/note/attach-audio.js";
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

const today = DateTime.makeZonedUnsafe(DateTime.nowUnsafe(), {
  timeZone: DateTime.zoneMakeLocal(),
});

const daysAgo = (days: number) =>
  today.pipe(
    DateTime.subtract({ days }),
    DateTime.setParts({ hour: 12, millisecond: 0, minute: 0, second: 0 }),
    DateTime.toEpochMillis
  );

const fromSam = (index: number, title: string, days: number) =>
  makeNote(100 + index, {
    ownerId: "sam",
    ownerName: "Sam",
    recordedAt: daysAgo(days),
    title,
    visibility: "workspace",
  });

const lullaby = fromSam(1, "Lullaby", 1);

const firstSteps = fromSam(2, "First steps", 2);

const weekOld = makeNote(103, {
  ownerId: "alex",
  ownerName: "Alex",
  recordedAt: daysAgo(7),
  title: "Walk by the river",
  visibility: "private",
});

const feedNotes = [lullaby, firstSteps, weekOld];

const family = Locator.className("feed-family");

const replay = Locator.className("feed-replay");

const familyTitles = Locator.inside(
  family,
  Locator.className("feed-title-text")
);

const playing = (noteId: string, patch: { readonly playing?: boolean } = {}) =>
  AttachAudio({
    playing: true,
    rate: 1,
    seekMs: 0,
    seekRequest: 0,
    src: `blob:${noteId}`,
    ...patch,
  });

const playbackOf = (noteId: string) => ({
  durationMs: 12_000,
  peaks: [],
  url: `blob:${noteId}`,
});

describe("the top of the timeline", () => {
  it.effect(
    "plays a family note in place, keeps it there once heard, and stops it for the next",
    () =>
      Effect.gen(function* playsInPlace() {
        const s = yield* start();

        s.loaded("marks", { opened: [], since: 0 })
          .loaded("taxonomy", { tags: [] })
          .loaded("pages", [page(feedNotes, true)])
          .mounted(HtmlMount.OnScreen, false)
          .expect(familyTitles)
          .toHaveCount(2)
          .expect(
            Locator.inside(family, HtmlLocator.role("img", { name: "New" }))
          )
          .toHaveCount(2)
          .click(HtmlLocator.role("button", { name: "Play Lullaby" }))
          .expectExact(MarkNoteOpened.make({ noteId: lullaby.id }))
          .resolve(MarkNoteOpened, Component.noop)
          .loaded("marks", { opened: [lullaby.id], since: 0 })
          .loaded("playback", playbackOf(lullaby.id))
          .expectMount(playing(lullaby.id))
          .mounted(AttachAudio, AudioReport.Playing())
          .mounted(AttachAudio, AudioReport.Progressed({ ms: 3000 }))
          .expect(HtmlLocator.role("button", { name: "Pause Lullaby" }))
          .toExist()
          .expect(Locator.inside(family, Locator.text("0:03 / 0:12")))
          .toExist()
          .expect(familyTitles)
          .toHaveCount(2)
          .expect(
            Locator.inside(family, HtmlLocator.role("img", { name: "New" }))
          )
          .toHaveCount(1)
          .click(HtmlLocator.role("button", { name: "Play First steps" }))
          .expectExact(MarkNoteOpened.make({ noteId: firstSteps.id }))
          .resolve(MarkNoteOpened, Component.noop)
          .expect(HtmlLocator.role("button", { name: "Play Lullaby" }))
          .toExist()
          .loaded("playback", playbackOf(firstSteps.id))
          .expectMount(playing(firstSteps.id))
          .click(HtmlLocator.role("button", { name: "Pause First steps" }))
          .expectMount(playing(firstSteps.id, { playing: false }));
      })
  );

  it.effect("brings back the note recorded a week ago and plays it", () =>
    Effect.gen(function* replays() {
      const s = yield* start();

      s.loaded("marks", { opened: [], since: 0 })
        .loaded("taxonomy", { tags: [] })
        .loaded("pages", [page(feedNotes, true)])
        .mounted(HtmlMount.OnScreen, false)
        .expect(Locator.inside(replay, Locator.tag("h2")))
        .toHaveText("A week ago")
        .expect(Locator.inside(replay, Locator.className("feed-title-text")))
        .toHaveText("Walk by the river")
        .expect(
          Locator.inside(replay, HtmlLocator.role("img", { name: "New" }))
        )
        .toHaveCount(0)
        .click(HtmlLocator.role("button", { name: "Play Walk by the river" }))
        .expectExact(MarkNoteOpened.make({ noteId: weekOld.id }))
        .resolve(MarkNoteOpened, Component.noop)
        .loaded("playback", playbackOf(weekOld.id))
        .expectMount(playing(weekOld.id))
        .expect(familyTitles)
        .toHaveCount(2);
    })
  );

  it.effect("is absent while the timeline is searched or filtered", () =>
    Effect.gen(function* hidesWhenNarrowed() {
      const narrowed = [
        { show: "shared" as const },
        { show: "private" as const },
        { by: "sam" },
        { tag: ["kids"] },
      ];

      for (const search of narrowed) {
        const s = yield* start(search);

        s.loaded("marks", { opened: [], since: 0 })
          .loaded("taxonomy", taxonomy)
          .loaded("pages", [page(feedNotes, true)])
          .mounted(HtmlMount.OnScreen, false)
          .expect(family)
          .toBeAbsent()
          .expect(replay)
          .toBeAbsent();
      }

      const searched = yield* start({ q: "river" });

      searched
        .loaded("marks", { opened: [], since: 0 })
        .loaded("taxonomy", taxonomy)
        .loaded("search", {
          notes: feedNotes.map((note) => ({ ...note, excerpt: null })),
        })
        .expect(family)
        .toBeAbsent()
        .expect(replay)
        .toBeAbsent();
    })
  );

  it.effect("is absent when nothing is new and no day comes back", () =>
    Effect.gen(function* staysAway() {
      const s = yield* start();

      s.loaded("marks", { opened: [lullaby.id], since: 0 })
        .loaded("taxonomy", { tags: [] })
        .loaded("pages", [page([lullaby], true)])
        .mounted(HtmlMount.OnScreen, false)
        .expect(rowTitles)
        .toHaveText("Lullaby")
        .expect(Locator.className("feed"))
        .toBeAbsent();
    })
  );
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

  it.effect(
    "says it is searching, then lists hits by relevance with the matching words marked",
    () =>
      Effect.gen(function* searches() {
        const s = yield* start({ q: "  river " });
        const hits = Locator.className("hits");

        s.loaded("marks", { opened: [], since: 0 })
          .loaded("taxonomy", { tags: [] })
          .expect(HtmlLocator.role("status"))
          .toHaveText("Searching…")
          .loaded("search", {
            notes: [
              {
                ...weekOld,
                excerpt: [
                  { match: false, text: "a walk by the " },
                  { match: true, text: "river" },
                ],
              },
              { ...lullaby, excerpt: null },
            ],
          })
          .expectNone()
          .expect(hits)
          .toHaveText(/Walk by the river.*Lullaby/u)
          .expect(Locator.inside(hits, Locator.tag("mark")))
          .toHaveText("river")
          .expect(Locator.className("hits-count"))
          .toHaveText("2 notes");
      })
  );

  it.effect("names the query when nothing matches", () =>
    Effect.gen(function* noHits() {
      const s = yield* start({ q: "kupa" });

      s.loaded("marks", { opened: [], since: 0 })
        .loaded("taxonomy", { tags: [] })
        .loaded("search", { notes: [] })
        .expect(Locator.className("list-status"))
        .toHaveText(/Nothing matches “kupa”/u);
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
