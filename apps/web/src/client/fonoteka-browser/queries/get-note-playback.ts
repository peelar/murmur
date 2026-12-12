import { browserApi, sharedNoteApi } from "@fonoteka/core/contracts";
import { Effect, Schema } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { Query, UiHttpApi, UiSchema } from "effect/ui";

import { decodePeaks } from "../../audio.js";
import { NoteIdSchema } from "../../domain/note.js";
import { FonotekaShared } from "../../fonoteka-shared/services/fonoteka-shared.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

const PEAK_RESOLUTION = 240;

const getNoteAudio = UiHttpApi.schemas({
  api: browserApi.api,
  endpoint: "getNoteAudio",
  group: "capabilities",
});

const getSharedNoteAudio = UiHttpApi.schemas({
  api: sharedNoteApi.api,
  endpoint: "getSharedNoteAudio",
  group: "capabilities",
});

export const PlaybackSource = UiSchema.TaggedEnum({
  Note: { noteId: NoteIdSchema },
  ShareLink: { token: Schema.String },
});

export const PlaybackSchema = Schema.Struct({
  durationMs: Schema.NullOr(Schema.Finite),
  peaks: Schema.Array(Schema.Finite),
  url: Schema.String,
});

export type Playback = typeof PlaybackSchema.Type;

export class GetNotePlayback extends Query.Service<GetNotePlayback>()(
  "fonoteka-browser/get-note-playback",
  {
    args: { source: PlaybackSource },
    error: Schema.Union([getNoteAudio.error, getSharedNoteAudio.error]),
    idleTimeToLive: "10 minutes",
    server: false,
    staleTime: Infinity,
    success: PlaybackSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* getNotePlayback() {
      const browser = yield* FonotekaBrowser;
      const shared = yield* FonotekaShared;

      const recordingOf = (source: typeof PlaybackSource.Type) =>
        PlaybackSource.match(source, {
          Note: ({ noteId }) =>
            HttpApiClientError.wrap(
              browser.capabilities.getNoteAudio({
                params: { noteId },
                query: {},
              })
            ),
          ShareLink: ({ token }) =>
            HttpApiClientError.wrap(
              shared.capabilities.getSharedNoteAudio({
                params: { token },
                query: {},
              })
            ),
        });

      return ({ source }) =>
        recordingOf(source).pipe(
          Effect.flatMap((bytes) => {
            const blob = new Blob([new Uint8Array(bytes)], {
              type: "audio/wav",
            });

            return Effect.tryPromise(
              // @effect-diagnostics-next-line asyncFunction:off -- Web Audio decoding is a native browser promise.
              async () => await decodePeaks(blob, PEAK_RESOLUTION)
            ).pipe(
              Effect.orElseSucceed(() => ({ durationMs: null, peaks: [] })),
              Effect.map((decoded): Playback => ({
                durationMs: decoded.durationMs,
                peaks: decoded.peaks,
                url: URL.createObjectURL(blob),
              }))
            );
          })
        );
    })
  );
}
