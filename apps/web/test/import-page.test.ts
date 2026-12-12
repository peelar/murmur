import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { Router, Subscription } from "effect/ui";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator, Story } from "effect/ui/testing";

import { PrepareRecording } from "../src/app/import/prepare-recording.js";
import { ReadRecordings } from "../src/app/import/read-recordings.js";
import { UploadRecording } from "../src/app/import/upload-recording.js";
import {
  ImportPageMessage,
  ImportPageNoDeps,
} from "../src/app/pages/import-page.js";
import { IdempotencyKeySchema } from "../src/app/record/keep-take.js";
import { NoteIdSchema } from "../src/client/domain/note.js";
import type { Session } from "../src/client/domain/session.js";

const alex: Session = {
  email: "alex@example.com",
  id: "alex",
  name: "Alex",
  role: "member",
};

const key = Schema.decodeSync(IdempotencyKeySchema)(
  "0199aaaa-0000-8000-8000-000000000001"
);

const noteId = Schema.decodeSync(NoteIdSchema)(
  "0199bbbb-0000-7000-8000-000000000001"
);

const earlierNoteId = Schema.decodeSync(NoteIdSchema)(
  "0199bbbb-0000-7000-8000-000000000002"
);

const JUNE_2019 = Date.UTC(2019, 5, 1, 12);

const MARCH_2021 = Date.UTC(2021, 2, 14, 12);

const files = ["memo.m4a", "shopping.m4a", "kennedy.wav"].map(
  (name) => new File(["audio"], name)
);

const recordings = [
  { fromFile: false, id: 1, name: "memo.m4a", recordedAt: JUNE_2019 },
  { fromFile: true, id: 2, name: "shopping.m4a", recordedAt: MARCH_2021 },
  { fromFile: true, id: 3, name: "kennedy.wav", recordedAt: MARCH_2021 },
];

const choose = HtmlLocator.label("Choose recordings");

const start = HtmlLocator.role("button", { name: "Start import" });

const rows = HtmlLocator.role("listitem");

const row = (name: string) =>
  Locator.make(`row of ${name}`, (root) =>
    rows.all(root).filter((node) => Locator.textOf(node).includes(name))
  );

const blocked = Subscription.keyOf("effect/ui/Router/blocked", ["import"]);

describe("the import page", () => {
  it.effect(
    "lists each file with its date first, then imports one at a time and carries on past a file it skips",
    () =>
      Effect.gen(function* imports() {
        const s = yield* HtmlScene.make(ImportPageNoDeps, { viewer: alex });

        s.expect(start)
          .toHaveCount(0)
          .change(choose, { files })
          .expectExact(ReadRecordings.make({ files }))
          .resolve(ReadRecordings, recordings)
          .expect(rows)
          .toHaveCount(3)
          .expect(row("memo.m4a"))
          .toHaveText(/1 June 2019, \d+:\d+.*Waiting/u)
          .expect(row("shopping.m4a"))
          .toHaveText(/14 March 2021, \d+:\d+ · file date/u)
          .expectNone();

        const converting = (id: number) => {
          s.expectExact(PrepareRecording);
          assert.deepStrictEqual(s.pending[0]?.command.args, {
            id,
            owner: "alex",
          });
        };

        s.click(start);
        converting(1);

        s.expect(row("memo.m4a"))
          .toHaveText(/Converting/u)
          .expect(row("shopping.m4a"))
          .toHaveText(/Waiting/u)
          .expect(HtmlLocator.role("status"))
          .toHaveText("Importing 1 of 3. Keep this page open.")
          .expect(start)
          .toHaveCount(0)
          .resolve(PrepareRecording, key)
          .expectExact(UploadRecording);

        assert.deepStrictEqual(s.pending[0]?.command.args, {
          id: 1,
          key,
          recordedAt: JUNE_2019,
        });

        s.expect(row("memo.m4a"))
          .toHaveText(/Uploading/u)
          .resolve(UploadRecording, { duplicate: false, noteId })
          .expect(HtmlLocator.role("link", { name: "Imported" }))
          .toHaveAttribute("href", new RegExp(`/n/${noteId}`, "u"));
        converting(2);

        s.fail(PrepareRecording, "Fonoteka can't read this file as audio.")
          .expect(row("shopping.m4a"))
          .toHaveText(/Skipped.*Fonoteka can't read this file as audio\./u);
        converting(3);

        s.resolve(PrepareRecording, key)
          .resolve(UploadRecording, {
            duplicate: true,
            noteId: earlierNoteId,
          })
          .expect(HtmlLocator.role("link", { name: "Already imported" }))
          .toHaveAttribute("href", new RegExp(`/n/${earlierNoteId}`, "u"))
          .expect(HtmlLocator.role("status"))
          .toHaveText("Done. Imported: 1, already imported: 1, skipped: 1.")
          .expectNone();
      })
  );

  it.effect(
    "holds the person on the page while importing, and leaves once they confirm",
    () =>
      Effect.gen(function* leaves() {
        const s = yield* Story.make(ImportPageNoDeps, { viewer: alex });

        const attempt = Router.Attempt.members[0].make({
          href: "/",
          replace: false,
        });

        s.send(ImportPageMessage.ReadFiles({ recordings }));
        assert.deepStrictEqual(s.subscriptions, []);

        s.send(ImportPageMessage.ClickedStart());
        assert.deepStrictEqual(s.subscriptions, [blocked]);

        s.keepPending(PrepareRecording)
          .send(ImportPageMessage.TriedToLeave({ attempt }))
          .send(ImportPageMessage.CancelledLeave());
        assert.deepStrictEqual(s.subscriptions, [blocked]);
        assert.deepStrictEqual(
          s.pending.map(({ command }) => command.name),
          ["import/PrepareRecording"]
        );

        s.send(ImportPageMessage.TriedToLeave({ attempt })).send(
          ImportPageMessage.ConfirmedLeave()
        );
        assert.deepStrictEqual(s.subscriptions, []);
        assert.deepStrictEqual(
          s.interrupted.map(({ name }) => name),
          ["import/PrepareRecording"]
        );
        s.expectExact(Router.Retry.make({ attempt })).resolve(
          Router.Retry,
          "navigated"
        );
      })
  );
});
