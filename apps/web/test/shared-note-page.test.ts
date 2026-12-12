import { describe, it } from "@effect/vitest";
import { ShareLinkNotFound, WorkspaceIdSchema } from "@fonoteka/core";
import { Effect, Schema } from "effect";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";

import { SharedNotePageNoDeps } from "../src/app/pages/shared-note-page.js";

const token = "ab".repeat(32);

const workspace = Schema.decodeSync(WorkspaceIdSchema)("home");

const shared = {
  durationMs: 24_000,
  recordedAt: 1_765_000_000_000,
  recordedBy: "Alex",
  state: "ready" as const,
  summary: null,
  title: null,
  transcript: "More blueberries please. He said all three words.",
};

describe("the shared note page", () => {
  it.effect("shows a guest the note behind the link and who sent it", () =>
    Effect.gen(function* guestReads() {
      const s = yield* HtmlScene.make(SharedNotePageNoDeps, { token });

      s.loaded("note", shared)
        .expect(
          HtmlLocator.role("heading", { name: "More blueberries please." })
        )
        .toExist()
        .expect(Locator.text("Alex shared this recording with you."))
        .toExist()
        .expect(Locator.className("transcript"))
        .toHaveText(/He said all three words\./u)
        .expect(HtmlLocator.role("link"))
        .toBeAbsent();
    })
  );

  it.effect("says so when the link was switched off", () =>
    Effect.gen(function* linkGone() {
      const s = yield* HtmlScene.make(SharedNotePageNoDeps, { token });

      s.loadFailed("note", new ShareLinkNotFound({ workspace }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/This link no longer works/u)
        .expect(HtmlLocator.role("heading"))
        .toBeAbsent();
    })
  );
});
