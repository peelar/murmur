import { describe, expect, it } from "@effect/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { Effect } from "effect";
import { vi } from "vitest";

import { App } from "../src/client/app.js";
import { makeNote } from "./fixtures.js";

const DAY = 86_400_000;

const now = Math.floor(performance.timeOrigin + performance.now());

const notes = [
  makeNote(1, {
    deviceName: "Kitchen",
    recordedAt: now - 2 * DAY,
    tags: ["family", "kids"],
    transcript: "Ola said more blueberries please. Then she laughed.",
  }),
  makeNote(2, {
    recordedAt: now - 3 * DAY,
    summary: "A slow walk by the river.",
    tags: ["walks"],
    title: "Sunday by the river",
    transcript: "We walked by the river all afternoon.",
  }),
  makeNote(3, {
    recordedAt: now - 9 * DAY,
    tags: ["family"],
    transcript: "Grandma told the porridge story again.",
  }),
];

const taxonomy = {
  tags: [
    { description: "Our people", name: "Family", tag: "family" },
    { description: "The little ones", name: "Kids", tag: "kids" },
    { description: "Time outside", name: "Walks", tag: "walks" },
  ],
};

const NOTE_PATH = /^\/browser\/notes\/(?<id>[^/]+)(?<audio>\/audio)?$/u;

// @effect-diagnostics-next-line asyncFunction:off -- Stands in for the browser's native fetch to the capability projections.
const server = async (input: string) => {
  const url = new URL(input, "http://murmur.test");

  if (url.pathname === "/browser/listNotes") {
    return Response.json({ next: null, notes });
  }

  if (url.pathname === "/browser/taxonomy") {
    return Response.json(taxonomy);
  }

  const match = NOTE_PATH.exec(url.pathname)?.groups;

  if (match?.audio !== undefined) {
    return new Response(new Blob([new Uint8Array(44)], { type: "audio/wav" }));
  }

  const note = notes.find((candidate) => candidate.id === match?.id);

  return await Promise.resolve(
    note === undefined ? new Response("", { status: 404 }) : Response.json(note)
  );
};

const findText = (text: string) =>
  Effect.promise(
    // @effect-diagnostics-next-line asyncFunction:off -- Testing Library waits for the rendered page with native promises.
    async () => await screen.findByText(text)
  );

const findTitle = () =>
  Effect.promise(
    // @effect-diagnostics-next-line asyncFunction:off -- Testing Library waits for the rendered page with native promises.
    async () => await screen.findByRole("heading", { level: 1 })
  );

describe("notes browser", () => {
  it.live("filters the vault by tag and opens a note to read it", () =>
    Effect.gen(function* browse() {
      vi.stubGlobal("fetch", server);
      window.location.hash = "#/";
      render(<App />);

      yield* findText("3 notes");
      expect(
        screen.getByText("Ola said more blueberries please.")
      ).toBeTruthy();
      expect(screen.getByText("Sunday by the river")).toBeTruthy();
      expect(screen.getByText("Kitchen")).toBeTruthy();

      const tags = screen.getByRole("navigation", { name: "Filter by tag" });
      fireEvent.click(
        within(tags).getByRole("button", { name: "Kids, 1 note" })
      );

      yield* findText("1 of 3 notes");
      expect(screen.queryByText("Sunday by the river")).toBeNull();

      fireEvent.click(
        screen.getByRole("link", { name: /Ola said more blueberries/u })
      );

      const title = yield* findTitle();

      expect(title.textContent).toBe("Ola said more blueberries please.");
      expect(
        screen.getByText("Ola said more blueberries please. Then she laughed.")
      ).toBeTruthy();

      const related = screen.getByRole("region", { name: "Related" });

      expect(
        within(related).getByText("Grandma told the porridge story again.")
      ).toBeTruthy();
      expect(within(related).queryByText("Sunday by the river")).toBeNull();
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          cleanup();
          vi.unstubAllGlobals();
        })
      )
    )
  );
});
