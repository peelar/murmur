import { describe, expect, it } from "@effect/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Effect } from "effect";
import { vi } from "vitest";

import { App } from "../src/client/app.js";

const ada = {
  email: "ada@example.com",
  id: "ada",
  name: "Ada",
  role: "admin",
};

const makeServer =
  (signedIn: boolean) =>
  // @effect-diagnostics-next-line asyncFunction:off -- Stands in for the browser's native fetch to the auth projection.
  async (input: string) => {
    const url = new URL(input, "http://murmur.test");

    return await Promise.resolve(
      url.pathname === "/api/auth/get-session"
        ? Response.json(signedIn ? { user: ada } : null)
        : new Response(null, { status: 404 })
    );
  };

const findText = (text: string) =>
  Effect.promise(
    // @effect-diagnostics-next-line asyncFunction:off -- Testing Library waits for the rendered page with native promises.
    async () => await screen.findByText(text)
  );

const cleanUp = Effect.sync(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the legacy screens", () => {
  it.live("shows a page of its own for an address that does not exist", () =>
    Effect.gen(function* opensNowhere() {
      vi.stubGlobal("fetch", makeServer(true));
      window.location.hash = "#/n/";
      render(<App />);

      yield* findText("This page doesn't exist.");
      expect(screen.getByRole("link", { name: "Back to notes" })).toBeTruthy();
    }).pipe(Effect.ensuring(cleanUp))
  );

  it.live("asks a visitor without a session to sign in first", () =>
    Effect.gen(function* signedOut() {
      vi.stubGlobal("fetch", makeServer(false));
      window.location.hash = "#/settings";
      render(<App />);

      yield* findText("Sign in to your notes.");
      expect(screen.getByLabelText("Password")).toBeTruthy();
    }).pipe(Effect.ensuring(cleanUp))
  );
});
