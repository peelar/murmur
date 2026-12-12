import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";

import { AttachAudio, AudioReport } from "../src/app/note/attach-audio.js";
import { PlayerNoDeps } from "../src/app/note/player.js";
import { PlaybackSource } from "../src/client/fonoteka-browser/queries/get-note-playback.js";
import { makeNote } from "./fixtures.js";

const note = makeNote(1, { durationMs: 24_000, recordedAt: 1_765_000_000_000 });

const playback = {
  durationMs: 24_000,
  peaks: [0.2, 0.8, 0.5],
  url: "blob:note",
};

const audio = (patch: Partial<Parameters<typeof AttachAudio>[0]> = {}) =>
  AttachAudio({
    playing: false,
    rate: 1,
    seekMs: 0,
    seekRequest: 0,
    src: playback.url,
    ...patch,
  });

const time = Locator.className("time");

describe("the player", () => {
  it.effect("plays, follows the recording, seeks and rewinds at the end", () =>
    Effect.gen(function* plays() {
      const s = yield* HtmlScene.make(PlayerNoDeps, {
        durationMs: note.durationMs,
        source: PlaybackSource.Note({ noteId: note.id }),
      });

      s.expect(HtmlLocator.role("button", { name: "Play" }))
        .toBeDisabled()
        .loaded("playback", playback)
        .expectMount(audio())
        .click(HtmlLocator.role("button", { name: "Play" }))
        .expectMount(audio({ playing: true }))
        .mounted(AttachAudio, AudioReport.Playing())
        .mounted(AttachAudio, AudioReport.Progressed({ ms: 2000 }))
        .expect(time)
        .toHaveText("0:02 / 0:24")
        .type(HtmlLocator.role("slider", { name: "Position" }), "15000")
        .expectMount(audio({ playing: true, seekMs: 15_000, seekRequest: 1 }))
        .expect(time)
        .toHaveText("0:15 / 0:24")
        .mounted(AttachAudio, AudioReport.Ended())
        .expectMount(audio({ seekRequest: 2 }))
        .expect(HtmlLocator.role("button", { name: "Play" }))
        .toExist();
    })
  );

  it.effect("cycles the speed on a phone", () =>
    Effect.gen(function* speeds() {
      const s = yield* HtmlScene.make(PlayerNoDeps, {
        durationMs: note.durationMs,
        source: PlaybackSource.Note({ noteId: note.id }),
      });

      s.loaded("playback", playback)
        .expectMount(audio())
        .click(HtmlLocator.role("button", { name: "Speed 1×" }))
        .expectMount(audio({ rate: 1.5 }))
        .click(HtmlLocator.role("button", { name: "Speed 1.5×" }))
        .click(HtmlLocator.role("button", { name: "Speed 2×" }))
        .expectMount(audio({ rate: 1 }));
    })
  );
});
