import { ArchiveUnavailable, AudioArchive } from "@murmur/core";
import type { AudioContentType, NoteId, WorkspaceId } from "@murmur/core";
import { Crypto, Effect, FileSystem, Layer, Path, Schema } from "effect";

export interface LocalAudioArchiveOptions {
  readonly directory: string;
}

const extensionFor: Record<AudioContentType, string> = {
  "audio/wav": "wav",
};

const unavailable =
  (workspace: WorkspaceId, operation: string) =>
  (cause: { readonly message: string }) =>
    new ArchiveUnavailable({ operation, reason: cause.message, workspace });

const encodeHex = Schema.encodeEffect(Schema.Uint8ArrayFromHex);

const AudioKey = Schema.String.check(
  Schema.isPattern(/^audio\/[0-9a-f-]{36}\.[a-z0-9]+$/u)
);

export const localAudioArchiveLayer = (options: LocalAudioArchiveOptions) =>
  Layer.effect(
    AudioArchive,
    Effect.gen(function* makeLocalAudioArchive() {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const crypto = yield* Crypto.Crypto;

      const workspaceDirectory = (workspace: WorkspaceId) =>
        path.join(options.directory, "workspaces", workspace);

      const put = Effect.fn("AudioArchive.put")(function* put(
        workspace: WorkspaceId,
        noteId: NoteId,
        contentType: AudioContentType,
        bytes: Uint8Array
      ) {
        const audioKey = `audio/${noteId}.${extensionFor[contentType]}`;
        const target = path.join(workspaceDirectory(workspace), audioKey);
        const staging = `${target}.partial`;

        yield* fileSystem
          .makeDirectory(path.dirname(target), { recursive: true })
          .pipe(Effect.mapError(unavailable(workspace, "create a directory")));
        yield* fileSystem
          .writeFile(staging, bytes)
          .pipe(Effect.mapError(unavailable(workspace, "write audio")));
        yield* fileSystem
          .rename(staging, target)
          .pipe(Effect.mapError(unavailable(workspace, "commit audio")));

        const sha256 = yield* crypto
          .digest("SHA-256", bytes)
          .pipe(
            Effect.flatMap(encodeHex),
            Effect.mapError(unavailable(workspace, "hash audio"))
          );

        return { audioKey, byteLength: bytes.byteLength, sha256 };
      });

      const get = Effect.fn("AudioArchive.get")(function* get(
        workspace: WorkspaceId,
        audioKey: string
      ) {
        const key = yield* Schema.decodeEffect(AudioKey)(audioKey).pipe(
          Effect.mapError(unavailable(workspace, "resolve an audio key"))
        );

        return yield* fileSystem
          .readFile(path.join(workspaceDirectory(workspace), key))
          .pipe(Effect.mapError(unavailable(workspace, "read audio")));
      });

      const remove = Effect.fn("AudioArchive.remove")(function* remove(
        workspace: WorkspaceId,
        audioKey: string
      ) {
        const key = yield* Schema.decodeEffect(AudioKey)(audioKey).pipe(
          Effect.mapError(unavailable(workspace, "resolve an audio key"))
        );

        yield* fileSystem
          .remove(path.join(workspaceDirectory(workspace), key), {
            force: true,
          })
          .pipe(Effect.mapError(unavailable(workspace, "delete audio")));
      });

      return AudioArchive.of({ get, put, remove });
    })
  );
