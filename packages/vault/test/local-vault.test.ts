import { NodeServices } from "@effect/platform-node";
import { describe, expect, it } from "@effect/vitest";
import {
  DeviceIdSchema,
  IdempotencyKeySchema,
  NoteIdSchema,
  recordedCapture,
  Vault,
  WorkspaceIdSchema,
} from "@murmur/core";
import type { NewCapture, Note, NoteCursor } from "@murmur/core";
import { Crypto, Effect, FileSystem, Option, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import { localVaultLayer } from "../src/index.js";

const primary = Schema.decodeSync(WorkspaceIdSchema)("primary");

const neighbour = Schema.decodeSync(WorkspaceIdSchema)("neighbour");

const makeCapture = Effect.fn("makeCapture")(function* makeCapture(
  receivedAt: number
) {
  const crypto = yield* Crypto.Crypto;

  const id = yield* crypto.randomUUIDv7.pipe(
    Effect.flatMap(Schema.decodeEffect(NoteIdSchema))
  );

  const idempotencyKey = yield* crypto.randomUUIDv4.pipe(
    Effect.flatMap(Schema.decodeEffect(IdempotencyKeySchema))
  );

  return {
    audioKey: `audio/${id}.wav`,
    byteLength: 4,
    contentType: "audio/wav",
    deviceId: null,
    durationMs: null,
    id,
    idempotencyKey,
    receivedAt,
    recordedAt: receivedAt,
    sha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
  } satisfies NewCapture;
});

const inTempVault = <A, E, R>(
  use: (directory: string) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* provisionTempVault() {
    const fileSystem = yield* FileSystem.FileSystem;
    const directory = yield* fileSystem.makeTempDirectoryScoped();

    return yield* use(directory);
  });

const readAllPages = Effect.fn("readAllPages")(function* readAllPages(
  limit: number,
  maximumPages: number
) {
  const vault = yield* Vault;
  const seen: Note[] = [];
  let after = Option.none<NoteCursor>();

  for (let pages = 0; pages < maximumPages; pages += 1) {
    const page = yield* vault.listNotes(primary, limit, after);
    seen.push(...page.notes);

    if (page.next === null) {
      return seen;
    }

    after = Option.some(page.next);
  }

  return yield* Effect.die(
    new Error(`paging did not finish within ${maximumPages} pages`)
  );
});

const PagingScenario = Schema.Struct({
  limit: Schema.Int.check(Schema.isBetween({ maximum: 7, minimum: 1 })),
  receivedTimes: Schema.Array(
    Schema.Int.check(Schema.isBetween({ maximum: 4, minimum: 0 }))
  ).check(Schema.isMaxLength(20)),
});

interface Ordered {
  readonly id: string;
  readonly receivedAt: number;
}

const newestFirst = (left: Ordered, right: Ordered) =>
  right.receivedAt - left.receivedAt || (right.id > left.id ? 1 : -1);

it.layer(NodeServices.layer)("local SQLite vault", (test) => {
  describe("captures", () => {
    test.effect("replaying an idempotency key writes nothing", () =>
      inTempVault((directory) =>
        Effect.gen(function* replay() {
          const vault = yield* Vault;
          const capture = yield* makeCapture(1000);
          const first = yield* vault.recordCapture(primary, capture);

          const replayed = yield* vault.recordCapture(primary, {
            ...capture,
            id: (yield* makeCapture(2000)).id,
          });

          const page = yield* vault.listNotes(primary, 100, Option.none());

          expect(recordedCapture.$is("Recorded")(first)).toBe(true);
          expect(recordedCapture.$is("Duplicate")(replayed)).toBe(true);
          expect(replayed.note.id).toBe(capture.id);
          expect(page.notes.map((note) => note.id)).toEqual([capture.id]);
          expect(page.notes[0]?.state).toBe("captured");
        }).pipe(Effect.provide(localVaultLayer({ directory })))
      )
    );

    test.effect("keeps workspaces apart", () =>
      inTempVault((directory) =>
        Effect.gen(function* isolation() {
          const vault = yield* Vault;
          const capture = yield* makeCapture(1000);
          yield* vault.recordCapture(primary, capture);

          expect(Option.isSome(yield* vault.getNote(primary, capture.id))).toBe(
            true
          );
          expect(
            Option.isNone(yield* vault.getNote(neighbour, capture.id))
          ).toBe(true);
          expect(
            Option.isNone(
              yield* vault.findByIdempotencyKey(
                neighbour,
                capture.idempotencyKey
              )
            )
          ).toBe(true);
        }).pipe(Effect.provide(localVaultLayer({ directory })))
      )
    );

    test.effect("survives closing and reopening the workspace file", () =>
      inTempVault((directory) =>
        Effect.gen(function* reopen() {
          const capture = yield* makeCapture(1000);

          yield* Vault.use((vault) =>
            vault.recordCapture(primary, capture)
          ).pipe(Effect.provide(localVaultLayer({ directory })));

          const found = yield* Vault.use((vault) =>
            vault.getNote(primary, capture.id)
          ).pipe(Effect.provide(localVaultLayer({ directory })));

          expect(Option.getOrUndefined(found)?.sha256).toBe(capture.sha256);
        })
      )
    );

    test.effect(
      "reads back the capture's duration and its recording device's name",
      () =>
        inTempVault((directory) =>
          Effect.gen(function* deviceAndDuration() {
            const vault = yield* Vault;
            const crypto = yield* Crypto.Crypto;

            const deviceId = yield* crypto.randomUUIDv7.pipe(
              Effect.flatMap(Schema.decodeEffect(DeviceIdSchema))
            );

            yield* vault.registerDevice(primary, {
              createdAt: 500,
              id: deviceId,
              name: "Kitchen",
              tokenSha256: "unused",
            });

            const fromDevice = {
              ...(yield* makeCapture(1000)),
              deviceId,
              durationMs: 48_250,
            };

            const anonymous = yield* makeCapture(2000);
            yield* vault.recordCapture(primary, fromDevice);
            yield* vault.recordCapture(primary, anonymous);

            const recorded = Option.getOrUndefined(
              yield* vault.getNote(primary, fromDevice.id)
            );

            const unattributed = Option.getOrUndefined(
              yield* vault.getNote(primary, anonymous.id)
            );

            expect(recorded?.deviceName).toBe("Kitchen");
            expect(recorded?.durationMs).toBe(48_250);
            expect(unattributed?.deviceName).toBeNull();
            expect(unattributed?.durationMs).toBeNull();
          }).pipe(Effect.provide(localVaultLayer({ directory })))
        )
    );
  });

  describe("deleting", () => {
    test.effect(
      "removes a note with its derivations, keeps its neighbours, and is idempotent",
      () =>
        inTempVault((directory) =>
          Effect.gen(function* deletion() {
            const vault = yield* Vault;
            const doomed = yield* makeCapture(1000);
            const kept = yield* makeCapture(2000);
            yield* vault.recordCapture(primary, doomed);
            yield* vault.recordCapture(primary, kept);

            for (const capture of [doomed, kept]) {
              yield* vault.saveTranscript(
                primary,
                capture.id,
                {
                  language: "en",
                  model: "test",
                  text: "tomatoes by the fence",
                },
                3000
              );
              yield* vault.saveClassification(
                primary,
                capture.id,
                {
                  model: "test",
                  summary: "",
                  tags: ["garden"],
                  title: "Tomatoes",
                },
                3000
              );
            }

            const removed = yield* vault.deleteNote(primary, doomed.id);
            const again = yield* vault.deleteNote(primary, doomed.id);
            const page = yield* vault.listNotes(primary, 100, Option.none());
            const found = yield* vault.search(primary, "tomatoes", 10);

            expect(Option.getOrUndefined(removed)).toBe(doomed.audioKey);
            expect(Option.isNone(again)).toBe(true);
            expect(
              Option.isNone(yield* vault.getNote(primary, doomed.id))
            ).toBe(true);
            expect(page.notes.map((note) => note.id)).toEqual([kept.id]);
            expect(found.map((note) => note.id)).toEqual([kept.id]);
            expect(page.notes[0]?.tags).toEqual(["garden"]);
          }).pipe(Effect.provide(localVaultLayer({ directory })))
        )
    );
  });

  describe("paging", () => {
    test.effect.prop(
      "reads every note exactly once, newest first, for any page size",
      { scenario: Arbitrary.schema(PagingScenario) },
      ({ scenario: { limit, receivedTimes } }) =>
        inTempVault((directory) =>
          Effect.gen(function* paging() {
            const vault = yield* Vault;

            const captures = yield* Effect.all(
              receivedTimes.map((time) => makeCapture(time))
            );

            yield* Effect.all(
              captures.map((capture) => vault.recordCapture(primary, capture))
            );

            const pages = yield* readAllPages(limit, receivedTimes.length + 1);

            expect(pages.map((note) => note.id)).toEqual(
              captures.toSorted(newestFirst).map((capture) => capture.id)
            );
            expect(new Set(pages.map((note) => note.id)).size).toBe(
              captures.length
            );
          }).pipe(Effect.provide(localVaultLayer({ directory })))
        )
    );
  });
});
