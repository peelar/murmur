import { NodeHttpServer, NodeServices } from "@effect/platform-node";
import { expect, it } from "@effect/vitest";
import {
  captureNote,
  getNote,
  IdempotencyKeySchema,
  setTaxonomy,
} from "@murmur/core";
import {
  ConfigProvider,
  Effect,
  FileSystem,
  Layer,
  Ref,
  Schedule,
  Schema,
} from "effect";
import {
  HttpRouter,
  HttpServer,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import { selfHostFromConfig } from "../src/self-host.js";

interface Calls {
  readonly tags: Ref.Ref<number>;
  readonly text: Ref.Ref<number>;
}

interface Modules {
  readonly tags: boolean;
  readonly text: boolean;
  readonly taxonomy: boolean;
}

const transcript = "Visit my mother and father on Sunday";

const provider = (calls: Calls) =>
  HttpRouter.serve(
    Layer.mergeAll(
      HttpRouter.add(
        "POST",
        "/v1/audio/transcriptions",
        HttpServerResponse.jsonUnsafe({ language: "en", text: transcript })
      ),
      HttpRouter.add(
        "POST",
        "/v1/systemone",
        Effect.gen(function* decideTags() {
          yield* Ref.update(calls.tags, (count) => count + 1);

          return HttpServerResponse.jsonUnsafe({
            answers: {
              tag_0: { noul: 0.95, type: "noul" },
              tag_1: { noul: 0.1, type: "noul" },
            },
            model: "jev-resolved",
          });
        })
      ),
      HttpRouter.add(
        "POST",
        "/v1/chat/completions",
        Effect.gen(function* writeText() {
          yield* Ref.update(calls.text, (count) => count + 1);
          const request = yield* HttpServerRequest.HttpServerRequest;

          const body = yield* Schema.decodeUnknownEffect(
            Schema.Struct({
              messages: Schema.Array(Schema.Struct({ content: Schema.String })),
            })
          )(yield* request.json).pipe(Effect.orDie);

          expect(body.messages[0]?.content).not.toContain("tags");
          expect(body.messages[1]?.content).toBe(transcript);

          return HttpServerResponse.jsonUnsafe({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    summary: "A Sunday visit.",
                    tags: ["work", "invented"],
                    title: "Visit my parents",
                  }),
                },
              },
            ],
          });
        })
      )
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

const appFor = (modules: Modules, calls: Calls) =>
  Layer.unwrap(
    Effect.gen(function* provision() {
      const fs = yield* FileSystem.FileSystem;
      const directory = yield* fs.makeTempDirectoryScoped();
      const server = yield* HttpServer.HttpServer;
      const baseUrl = `${HttpServer.formatAddress(server.address)}/v1`;

      return selfHostFromConfig.pipe(
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({
              MURMUR_DATA_DIR: directory,
              MURMUR_JEV_API_KEY: "tag-key",
              MURMUR_JEV_ENABLED: String(modules.tags),
              MURMUR_JEV_MODEL: "jev-test",
              MURMUR_JEV_URL: baseUrl,
              MURMUR_SUMMARIZER_API_KEY: "text-key",
              MURMUR_SUMMARIZER_ENABLED: String(modules.text),
              MURMUR_SUMMARIZER_MODEL: "text-test",
              MURMUR_SUMMARIZER_URL: baseUrl,
              MURMUR_TRANSCRIBER_MODEL: "test-stt",
              MURMUR_TRANSCRIBER_URL: baseUrl,
              MURMUR_WORKSPACE: "modules-test",
            })
          )
        )
      );
    })
  ).pipe(
    Layer.provide(provider(calls)),
    Layer.provideMerge(NodeServices.layer)
  );

const taxonomy = setTaxonomy.handler({
  tags: [
    { description: "Parents and relatives", name: "Family" },
    { description: "Projects and colleagues", name: "Work" },
  ],
});

const captureAndSettle = Effect.gen(function* capture() {
  const { note } = yield* captureNote.handler({
    audio: Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0]),
    contentType: "audio/wav",
    idempotencyKey: yield* Schema.decodeEffect(IdempotencyKeySchema)(
      "6f1e7c3d-8a4b-4c2d-9e4f-5a6b0199a3b2"
    ),
    recordedAt: 1_760_000_000_000,
  });

  return yield* getNote.handler({ noteId: note.id }).pipe(
    Effect.repeat({
      schedule: Schedule.spaced("20 millis"),
      until: (value) => value.state === "ready" || value.state === "failed",
    }),
    Effect.timeout("15 seconds")
  );
});

const combinations: readonly Modules[] = [
  { tags: false, taxonomy: true, text: false },
  { tags: true, taxonomy: true, text: false },
  { tags: false, taxonomy: true, text: true },
  { tags: true, taxonomy: true, text: true },
  { tags: true, taxonomy: false, text: true },
  { tags: true, taxonomy: false, text: false },
];

for (const modules of combinations) {
  it.live(`independent modules ${JSON.stringify(modules)}`, () =>
    Effect.gen(function* independentModules() {
      const calls: Calls = {
        tags: yield* Ref.make(0),
        text: yield* Ref.make(0),
      };

      yield* Effect.gen(function* verifyPipeline() {
        if (modules.taxonomy) {
          yield* taxonomy;
        }

        const note = yield* captureAndSettle;
        const tagsRun = modules.tags && modules.taxonomy;

        expect(note.state).toBe("ready");
        expect(note.transcript).toBe(transcript);
        expect(note.tags).toEqual(tagsRun ? ["family"] : []);
        expect(note.title ?? "").toBe(modules.text ? "Visit my parents" : "");
        expect(note.summary ?? "").toBe(modules.text ? "A Sunday visit." : "");
        expect(yield* Ref.get(calls.tags)).toBe(tagsRun ? 1 : 0);
        expect(yield* Ref.get(calls.text)).toBe(modules.text ? 1 : 0);
      }).pipe(Effect.provide(appFor(modules, calls)));
    })
  );
}
