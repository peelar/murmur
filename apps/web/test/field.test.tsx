import { describe, expect, it } from "@effect/vitest";
import {
  NoteIdSchema,
  NoteNotFound,
  VaultUnavailable,
  WorkspaceIdSchema,
} from "@murmur/core";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Effect, Schema } from "effect";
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
    ownerId: "ada",
    ownerName: "Ada",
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
    { description: "Our people", name: "Family", tag: "family", tone: "1" },
    { description: "The little ones", name: "Kids", tag: "kids", tone: "2" },
    { description: "Time outside", name: "Walks", tag: "walks", tone: "3" },
  ],
};

const NOTE_PATH = /^\/browser\/notes\/(?<id>[^/]+)(?<audio>\/audio)?$/u;

const unavailable = () =>
  Response.json(
    Schema.encodeSync(VaultUnavailable)(
      new VaultUnavailable({
        operation: "delete a note",
        reason: "disk is busy",
        workspace: Schema.decodeSync(WorkspaceIdSchema)("default"),
      })
    ),
    { status: 422 }
  );

const missing = (id: string) =>
  Response.json(
    Schema.encodeSync(NoteNotFound)(
      new NoteNotFound({
        noteId: Schema.decodeSync(NoteIdSchema)(id),
        workspace: Schema.decodeSync(WorkspaceIdSchema)("default"),
      })
    ),
    { status: 422 }
  );

const visibilityRequests: unknown[] = [];

const ada = {
  email: "ada@example.com",
  id: "ada",
  name: "Ada",
  role: "admin",
};

const VisibilityChange = Schema.fromJsonString(
  Schema.Struct({ visibility: Schema.String })
);

const answerVisibility = (url: URL, init: RequestInit) => {
  const target = notes.find((candidate) => url.pathname.includes(candidate.id));

  visibilityRequests.push(
    Schema.decodeUnknownSync(VisibilityChange)(init.body)
  );

  return Response.json({ ...target, visibility: "private" });
};

const makeServer =
  (removed: Set<string>, refusing = false, signedIn = true) =>
  // @effect-diagnostics-next-line asyncFunction:off -- Stands in for the browser's native fetch to the capability projections.
  async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://murmur.test");
    const match = NOTE_PATH.exec(url.pathname)?.groups;

    if (init?.method === "PUT") {
      return answerVisibility(url, init);
    }

    if (init?.method === "DELETE") {
      if (refusing) {
        return unavailable();
      }

      removed.add(match?.id ?? "");

      return Response.json({ deleted: true });
    }

    if (url.pathname === "/api/auth/get-session") {
      return Response.json(signedIn ? { user: ada } : null);
    }

    if (url.pathname === "/browser/listNotes") {
      return Response.json({
        next: null,
        notes: notes.filter((note) => !removed.has(note.id)),
      });
    }

    if (url.pathname === "/browser/taxonomy") {
      return Response.json(taxonomy);
    }

    if (match?.audio !== undefined) {
      return new Response(
        new Blob([new Uint8Array(44)], { type: "audio/wav" })
      );
    }

    const note = notes.find((candidate) => candidate.id === match?.id);

    return await Promise.resolve(
      note === undefined || removed.has(note.id)
        ? missing(match?.id ?? "")
        : Response.json(note)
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

const findDialog = () =>
  Effect.promise(
    // @effect-diagnostics-next-line asyncFunction:off -- Testing Library waits for the rendered page with native promises.
    async () => await screen.findByRole("alertdialog")
  );

const dialogClosed = () =>
  Effect.promise(
    // @effect-diagnostics-next-line asyncFunction:off -- Testing Library waits for the rendered page with native promises.
    async () => {
      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).toBeNull();
      });
    }
  );

const cleanUp = Effect.sync(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("notes browser", () => {
  it.live(
    "replaces the recording placeholder with a truncated transcript without LLM text",
    () =>
      Effect.gen(function* transcriptTitle() {
        let current = makeNote(40, { recordedAt: now, state: "captured" });

        const answers = new Map<string, object>([
          ["/api/auth/get-session", { user: ada }],
          ["/browser/taxonomy", { tags: [] }],
        ]);

        vi.stubGlobal(
          "fetch",
          // @effect-diagnostics-next-line asyncFunction:off -- The browser fetch mock returns native responses to TanStack Query.
          async (input: string) => {
            const path = new URL(input, "http://murmur.test").pathname;

            return await Promise.resolve(
              Response.json(
                answers.get(path) ?? { next: null, notes: [current] }
              )
            );
          }
        );
        window.location.hash = "#/";
        render(<App />);

        yield* findText("Recording");
        current = {
          ...current,
          state: "ready",
          summary: "",
          tags: ["family"],
          title: "",
          transcript:
            "Remember to plant tomatoes along the south fence and water the garden before the afternoon heat arrives.",
        };

        yield* Effect.promise(
          // @effect-diagnostics-next-line asyncFunction:off -- Testing Library observes the actual query polling update with native promises.
          async () => {
            await screen.findByText(
              "Remember to plant tomatoes along the south fence and water the garden before…",
              {},
              { timeout: 5000 }
            );
          }
        );
        expect(screen.queryByText("Recording")).toBeNull();
      }).pipe(Effect.ensuring(cleanUp))
  );

  it.live(
    "discovers a device capture after all visible notes have settled",
    () =>
      Effect.gen(function* discoversCapture() {
        const external = makeNote(90, {
          deviceName: "ESP32 Wi-Fi",
          recordedAt: now,
          state: "transcribing",
          title: "New device capture",
          transcript: null,
        });

        let captured = false;
        const fallback = makeServer(new Set());
        vi.stubGlobal(
          "fetch",
          // @effect-diagnostics-next-line asyncFunction:off -- Testing the browser fetch boundary uses native promises.
          async (input: string, init?: RequestInit) =>
            input === "/browser/listNotes"
              ? Response.json({
                  next: null,
                  notes: captured ? [external, ...notes] : notes,
                })
              : await fallback(input, init)
        );
        window.location.hash = "#/";
        render(<App />);
        yield* findText("3 notes");
        captured = true;
        yield* Effect.promise(
          // @effect-diagnostics-next-line asyncFunction:off -- Testing Library observes real browser polling with native promises.
          async () =>
            await screen.findByText("New device capture", {}, { timeout: 4500 })
        );
        expect(screen.getByText("ESP32 Wi-Fi")).toBeTruthy();
      }).pipe(Effect.ensuring(cleanUp))
  );

  it.live("filters the vault by tag and opens a note to read it", () =>
    Effect.gen(function* browse() {
      vi.stubGlobal("fetch", makeServer(new Set()));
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

  it.live("asks first, then deletes the note and returns to the list", () =>
    Effect.gen(function* deletes() {
      const removed = new Set<string>();
      vi.stubGlobal("fetch", makeServer(removed));
      window.location.hash = `#/n/${notes[1]?.id}`;
      render(<App />);

      expect((yield* findTitle()).textContent).toBe("Sunday by the river");

      fireEvent.click(screen.getByRole("button", { name: "Delete note" }));
      const asking = yield* findDialog();

      expect(within(asking).getByText("Delete this note?")).toBeTruthy();
      fireEvent.click(within(asking).getByRole("button", { name: "Cancel" }));
      yield* dialogClosed();
      expect(removed.size).toBe(0);

      fireEvent.click(screen.getByRole("button", { name: "Delete note" }));
      const confirming = yield* findDialog();
      fireEvent.click(
        within(confirming).getByRole("button", { name: "Delete" })
      );

      yield* findText("2 notes");
      expect([...removed]).toEqual([notes[1]?.id]);
      expect(screen.queryByText("Sunday by the river")).toBeNull();
    }).pipe(Effect.ensuring(cleanUp))
  );

  it.live("keeps the note and says why when the delete fails", () =>
    Effect.gen(function* failsToDelete() {
      const removed = new Set<string>();
      vi.stubGlobal("fetch", makeServer(removed, true));
      window.location.hash = `#/n/${notes[1]?.id}`;
      render(<App />);
      yield* findTitle();

      fireEvent.click(screen.getByRole("button", { name: "Delete note" }));
      const dialog = yield* findDialog();
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

      yield* findText(
        "Murmur's notes aren't answering. Try again in a moment."
      );
      expect(screen.getByRole("alertdialog")).toBeTruthy();
      expect(removed.size).toBe(0);
      expect(
        screen.getByRole("heading", { hidden: true, level: 1 }).textContent
      ).toBe("Sunday by the river");
    }).pipe(Effect.ensuring(cleanUp))
  );

  it.live("explains a note that is no longer there", () =>
    Effect.gen(function* opensMissing() {
      vi.stubGlobal("fetch", makeServer(new Set([notes[1]?.id ?? ""])));
      window.location.hash = `#/n/${notes[1]?.id}`;
      render(<App />);

      yield* findText("This note is no longer in the vault.");
    }).pipe(Effect.ensuring(cleanUp))
  );

  it.live("shows a page of its own for an address that does not exist", () =>
    Effect.gen(function* opensNowhere() {
      vi.stubGlobal("fetch", makeServer(new Set()));
      window.location.hash = "#/n/";
      render(<App />);

      yield* findText("This page doesn't exist.");
      expect(screen.getByRole("link", { name: "Back to notes" })).toBeTruthy();
      expect(screen.queryByText(/Hey developer/u)).toBeNull();
    }).pipe(Effect.ensuring(cleanUp))
  );

  it.live(
    "asks a visitor without a session to sign in instead of showing notes",
    () =>
      Effect.gen(function* signedOut() {
        vi.stubGlobal("fetch", makeServer(new Set(), false, false));
        window.location.hash = "#/";
        render(<App />);

        yield* findText("Sign in to your notes.");
        expect(screen.getByLabelText("Password")).toBeTruthy();
        expect(screen.queryByText(/blueberries/u)).toBeNull();
      }).pipe(Effect.ensuring(cleanUp))
  );

  it.live(
    "lets the author make their note private with one quiet control",
    () =>
      Effect.gen(function* privacy() {
        vi.stubGlobal("fetch", makeServer(new Set()));
        window.location.hash = `#/n/${notes[1]?.id}`;
        render(<App />);

        yield* findTitle();
        fireEvent.click(screen.getByRole("button", { name: "Make private" }));

        yield* findText("Only you");
        expect(visibilityRequests).toEqual([{ visibility: "private" }]);
        expect(
          screen.getByRole("button", {
            name: "Only you can see this. Share it",
          })
        ).toBeTruthy();
      }).pipe(Effect.ensuring(cleanUp))
  );

  it.live("offers no privacy control on someone else's note", () =>
    Effect.gen(function* othersNote() {
      vi.stubGlobal("fetch", makeServer(new Set()));
      window.location.hash = `#/n/${notes[0]?.id}`;
      render(<App />);

      yield* findTitle();
      expect(screen.queryByRole("button", { name: "Make private" })).toBeNull();
    }).pipe(Effect.ensuring(cleanUp))
  );
});

for (const state of ["ready", "transcribing"] as const) {
  it.live(`explains an empty transcript when the note is ${state}`, () =>
    Effect.gen(function* emptyTranscript() {
      const note = makeNote(40, { recordedAt: now, state, transcript: "" });
      const fallback = makeServer(new Set());
      vi.stubGlobal(
        "fetch",
        // @effect-diagnostics-next-line asyncFunction:off -- Testing the browser fetch boundary uses native promises.
        async (input: string, init?: RequestInit) =>
          input === `/browser/notes/${note.id}`
            ? Response.json(note)
            : await fallback(input, init)
      );
      window.location.hash = `#/n/${note.id}`;
      render(<App />);
      yield* findText(
        state === "ready"
          ? "No speech was recognized in this recording."
          : "The transcript appears here once it’s ready."
      );
      expect(
        screen.queryByText(
          state === "ready"
            ? "The transcript appears here once it’s ready."
            : "No speech was recognized in this recording."
        )
      ).toBeNull();
    }).pipe(Effect.ensuring(cleanUp))
  );
}
