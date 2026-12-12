import { NodeCrypto, NodeServices } from "@effect/platform-node";
import { expect, it } from "@effect/vitest";
import { AudioArchive, WorkspaceIdSchema, NoteIdSchema } from "@fonoteka/core";
import { Effect, FileSystem, Layer, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import { localAudioArchiveLayer } from "../src/index.js";

const workspace = Schema.decodeSync(WorkspaceIdSchema)("primary");

const noteId = Schema.decodeSync(NoteIdSchema)(
  "0199a3b2-6f1e-7c3d-8a4b-1c2d3e4f5a6b"
);

const Recording = Schema.Struct({
  values: Schema.Array(
    Schema.Int.check(Schema.isBetween({ maximum: 255, minimum: 0 }))
  ).check(Schema.isMaxLength(4096)),
});

const emptySha256 =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

it.layer(
  Layer.mergeAll(
    NodeServices.layer,
    NodeCrypto.layerDigest,
    NodeCrypto.layerSecureRandom
  )
)("local audio archive", (test) => {
  test.effect.prop(
    "returns exactly the bytes it stored",
    { recording: Arbitrary.schema(Recording) },
    ({ recording }) =>
      Effect.gen(function* roundTrip() {
        const bytes = Uint8Array.from(recording.values);
        const fileSystem = yield* FileSystem.FileSystem;
        const directory = yield* fileSystem.makeTempDirectoryScoped();

        return yield* Effect.gen(function* storeAndRead() {
          const archive = yield* AudioArchive;

          const stored = yield* archive.put(
            workspace,
            noteId,
            "audio/wav",
            bytes
          );

          const read = yield* archive.get(workspace, stored.audioKey);

          expect(Uint8Array.from(read)).toEqual(bytes);
          expect(stored.byteLength).toBe(bytes.byteLength);
          expect(stored.sha256).toMatch(/^[0-9a-f]{64}$/u);
        }).pipe(Effect.provide(localAudioArchiveLayer({ directory })));
      })
  );

  test.effect("hashes with SHA-256", () =>
    Effect.gen(function* knownDigest() {
      const fileSystem = yield* FileSystem.FileSystem;
      const directory = yield* fileSystem.makeTempDirectoryScoped();

      const stored = yield* AudioArchive.use((archive) =>
        archive.put(workspace, noteId, "audio/wav", new Uint8Array())
      ).pipe(Effect.provide(localAudioArchiveLayer({ directory })));

      expect(stored.sha256).toBe(emptySha256);
    })
  );

  test.effect("refuses keys that leave the workspace", () =>
    Effect.gen(function* traversal() {
      const fileSystem = yield* FileSystem.FileSystem;
      const directory = yield* fileSystem.makeTempDirectoryScoped();

      const refusal = yield* AudioArchive.use((archive) =>
        archive.get(workspace, "audio/../../../etc/passwd")
      ).pipe(
        Effect.provide(localAudioArchiveLayer({ directory })),
        Effect.flip
      );

      expect(refusal._tag).toBe("ArchiveUnavailable");
    })
  );

  test.effect(
    "forgets a removed recording, and removing it again is harmless",
    () =>
      Effect.gen(function* removal() {
        const fileSystem = yield* FileSystem.FileSystem;
        const directory = yield* fileSystem.makeTempDirectoryScoped();

        yield* Effect.gen(function* storeThenRemove() {
          const archive = yield* AudioArchive;

          const stored = yield* archive.put(
            workspace,
            noteId,
            "audio/wav",
            Uint8Array.from([1, 2, 3])
          );

          yield* archive.remove(workspace, stored.audioKey);
          yield* archive.remove(workspace, stored.audioKey);

          const gone = yield* archive
            .get(workspace, stored.audioKey)
            .pipe(Effect.flip);

          const refusal = yield* archive
            .remove(workspace, "audio/../vault.sqlite")
            .pipe(Effect.flip);

          expect(gone._tag).toBe("ArchiveUnavailable");
          expect(refusal._tag).toBe("ArchiveUnavailable");
        }).pipe(Effect.provide(localAudioArchiveLayer({ directory })));
      })
  );
});
