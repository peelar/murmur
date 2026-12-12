import { NodeHttpServer } from "@effect/platform-node";
import { expect, it } from "@effect/vitest";
import {
  captureNote,
  getNote,
  IdempotencyKeySchema,
  listTaxonomy,
  searchNotes,
  setTaxonomy,
} from "@fonoteka/core";
import {
  ConfigProvider,
  Effect,
  FileSystem,
  Layer,
  Schedule,
  Schema,
} from "effect";
import {
  HttpRouter,
  HttpServer,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import { nodePlatform } from "../src/node-platform.js";
import { selfHostFromConfig } from "../src/self-host.js";

const provider = HttpRouter.serve(
  Layer.mergeAll(
    HttpRouter.add(
      "POST",
      "/v1/audio/transcriptions",
      HttpServerResponse.jsonUnsafe({
        language: "en",
        text: "Visit my mother and father on Sunday",
      })
    ),
    HttpRouter.add(
      "POST",
      "/v1/systemone",
      Effect.gen(function* systemOne() {
        const request = yield* HttpServerRequest.HttpServerRequest;
        expect(request.headers.authorization).toBe("Bearer local-test-key");
        expect(yield* request.json).toMatchObject({
          model: "jev-test",
          questions: {
            tag_0: {
              instructions: {
                description: "Notes about my mother and father",
                tag: "Family",
              },
              type: "noul",
            },
          },
          state: "Visit my mother and father on Sunday",
        });

        return HttpServerResponse.jsonUnsafe({
          answers: {
            tag_0: { noul: 0.95, type: "noul" },
            tag_1: { noul: 0.6, type: "noul" },
          },
          model: "jev-test-resolved",
        });
      })
    )
  ),
  { disableListenLog: true, disableLogger: true }
).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

const app = Layer.unwrap(
  Effect.gen(function* provision() {
    const fileSystem = yield* FileSystem.FileSystem;
    const directory = yield* fileSystem.makeTempDirectoryScoped();
    const server = yield* HttpServer.HttpServer;
    const baseUrl = `${HttpServer.formatAddress(server.address)}/v1`;

    return selfHostFromConfig.pipe(
      Layer.provide(
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({
            FONOTEKA_DATA_DIR: directory,
            FONOTEKA_JEV_API_KEY: "local-test-key",
            FONOTEKA_JEV_MODEL: "jev-test",
            FONOTEKA_JEV_THRESHOLD: "0.8",
            FONOTEKA_JEV_URL: baseUrl,
            FONOTEKA_TRANSCRIBER_MODEL: "test-stt",
            FONOTEKA_TRANSCRIBER_URL: baseUrl,
            FONOTEKA_WORKSPACE: "jev-test",
          })
        )
      )
    );
  })
).pipe(Layer.provide(provider), Layer.provideMerge(nodePlatform));

const familyAndWork = setTaxonomy.handler({
  tags: [
    { description: "Notes about my mother and father", name: "Family" },
    { description: "Projects and colleagues", name: "Work" },
  ],
});

it.live(
  "processes a capture with the vault's tags through self-host HTTP adapters and SQLite",
  () =>
    Effect.gen(function* processesCapture() {
      yield* familyAndWork;

      const { note } = yield* captureNote.handler({
        audio: Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0]),
        contentType: "audio/wav",
        idempotencyKey: yield* Schema.decodeEffect(IdempotencyKeySchema)(
          "6f1e7c3d-8a4b-4c2d-9e4f-5a6b0199a3b2"
        ),
        recordedAt: 1_760_000_000_000,
      });

      const settled = yield* getNote.handler({ noteId: note.id }).pipe(
        Effect.repeat({
          schedule: Schedule.spaced("20 millis"),
          until: (value) => value.state === "ready" || value.state === "failed",
        }),
        Effect.timeout("15 seconds")
      );

      expect(settled.state).toBe("ready");
      expect(settled.transcript).toBe("Visit my mother and father on Sunday");
      expect(settled.tags).toEqual(["family"]);
      expect(settled.title).toBe("");
      const found = yield* searchNotes.handler({ limit: 5, query: "family" });
      expect(found.notes.map((value) => value.id)).toEqual([note.id]);
    }).pipe(Effect.provide(app))
);

it.live("lists the tags set in the vault, in order, with their colours", () =>
  Effect.gen(function* listsTaxonomy() {
    expect((yield* listTaxonomy.handler({})).tags).toEqual([]);
    yield* familyAndWork;

    expect(yield* listTaxonomy.handler({})).toEqual({
      tags: [
        {
          description: "Notes about my mother and father",
          name: "Family",
          tag: "family",
          tone: "1",
        },
        {
          description: "Projects and colleagues",
          name: "Work",
          tag: "work",
          tone: "2",
        },
      ],
    });
  }).pipe(Effect.provide(app))
);
