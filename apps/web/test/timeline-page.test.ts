import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlMount } from "effect/ui/html";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";

import { TimelinePageNoDeps } from "../src/app/pages/timeline-page.js";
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

const start = (search: { readonly q?: string; readonly show?: Show } = {}) =>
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
});
