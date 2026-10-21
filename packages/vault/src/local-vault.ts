import { SqliteClient, SqliteMigrator } from "@effect/sql-sqlite-node";
import { recordedCapture, Vault, VaultUnavailable } from "@murmur/core";
import type { WorkspaceId } from "@murmur/core";
import { Effect, FileSystem, Layer, Path, RcMap } from "effect";
import { Reactivity } from "effect/reactivity";
import { SqlClient } from "effect/sql";

import { migrations } from "./migrations.js";
import { WorkspaceStore } from "./store.js";

export interface LocalVaultOptions {
  readonly directory: string;
  readonly idleTimeToLive?: `${number} minutes` | undefined;
}

const unavailable =
  (workspace: WorkspaceId, operation: string) =>
  (cause: { readonly message: string }) =>
    new VaultUnavailable({ operation, reason: cause.message, workspace });

export const workspaceDatabasePath = (
  path: Path.Path,
  directory: string,
  workspace: WorkspaceId
) => path.join(directory, "workspaces", workspace, "vault.sqlite");

export const localVaultLayer = (options: LocalVaultOptions) =>
  Layer.effect(
    Vault,
    Effect.gen(function* makeLocalVault() {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const open = (workspace: WorkspaceId) =>
        Effect.gen(function* openWorkspace() {
          const filename = workspaceDatabasePath(
            path,
            options.directory,
            workspace
          );

          yield* fileSystem.makeDirectory(path.dirname(filename), {
            recursive: true,
          });
          const client = yield* SqliteClient.make({ filename });

          return yield* SqliteMigrator.run({ loader: migrations }).pipe(
            Effect.andThen(WorkspaceStore.make),
            Effect.provideService(SqlClient.SqlClient, client)
          );
        }).pipe(
          Effect.provide(Reactivity.layer),
          Effect.mapError(unavailable(workspace, "open"))
        );

      const stores = yield* RcMap.make({
        idleTimeToLive: options.idleTimeToLive ?? "5 minutes",
        lookup: open,
      });

      const withStore = <A, E extends { readonly message: string }>(
        workspace: WorkspaceId,
        operation: string,
        use: (store: WorkspaceStore["Service"]) => Effect.Effect<A, E>
      ) =>
        RcMap.get(stores, workspace).pipe(
          Effect.flatMap((store) =>
            use(store).pipe(Effect.mapError(unavailable(workspace, operation)))
          ),
          Effect.scoped
        );

      return Vault.of({
        deleteNote: (workspace, id) =>
          withStore(workspace, "delete a note", (store) =>
            store.deleteNote(id)
          ),
        findAudioKey: (workspace, id) =>
          withStore(workspace, "read an audio key", (store) =>
            store.findAudioKey(id)
          ),
        findByIdempotencyKey: (workspace, key) =>
          withStore(workspace, "find a capture", (store) =>
            store.findByKey(key)
          ),
        findDevice: (workspace, id) =>
          withStore(workspace, "read a device", (store) =>
            store.findDevice(id)
          ),
        findUnfinished: (workspace, limit) =>
          withStore(workspace, "list unfinished notes", (store) =>
            store.findUnfinished(limit)
          ),
        getNote: (workspace, id) =>
          withStore(workspace, "read a note", (store) => store.findById(id)),
        getTaxonomy: (workspace) =>
          withStore(workspace, "read the tags", (store) => store.getTaxonomy()),
        listDevices: (workspace) =>
          withStore(workspace, "list devices", (store) => store.allDevices()),
        listNotes: (workspace, limit, after) =>
          withStore(workspace, "list notes", (store) =>
            store.listNotes(limit, after)
          ),
        recordCapture: (workspace, capture) =>
          withStore(workspace, "record a capture", (store) =>
            store
              .recordCapture(capture)
              .pipe(
                Effect.map(({ inserted, note }) =>
                  inserted
                    ? recordedCapture.Recorded({ note })
                    : recordedCapture.Duplicate({ note })
                )
              )
          ),
        recordState: (workspace, id, change) =>
          withStore(workspace, "record a state", (store) =>
            store.recordState(id, change).pipe(Effect.asVoid)
          ),
        registerDevice: (workspace, device) =>
          withStore(workspace, "register a device", (store) =>
            store.registerDevice(device).pipe(Effect.asVoid)
          ),
        revokeDevice: (workspace, id, at) =>
          withStore(workspace, "revoke a device", (store) =>
            store.revokeDevice(id, at)
          ),
        saveClassification: (workspace, id, classification, at) =>
          withStore(workspace, "save a classification", (store) =>
            store.saveClassification(id, classification, at)
          ),
        saveTranscript: (workspace, id, transcription, at) =>
          withStore(workspace, "save a transcript", (store) =>
            store.saveTranscript(id, transcription, at)
          ),
        search: (workspace, query, limit) =>
          withStore(workspace, "search", (store) => store.search(query, limit)),
        setTaxonomy: (workspace, tags) =>
          withStore(workspace, "save the tags", (store) =>
            store.setTaxonomy(tags)
          ),
      });
    })
  );
