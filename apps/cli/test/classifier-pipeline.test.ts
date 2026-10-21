import { NodeHttpServer, NodeServices } from "@effect/platform-node";
import { expect, it } from "@effect/vitest";
import {
  captureNote,
  getNote,
  IdempotencyKeySchema,
  listTaxonomy,
  setTaxonomy,
} from "@murmur/core";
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

import { selfHostFromConfig } from "../src/self-host.js";

const familyAndWork = setTaxonomy.handler({
  tags: [
    { description: "Notes about my mother and father", name: "Family" },
    { description: "Projects and colleagues", name: "Work" },
  ],
});

const chatReply = HttpServerResponse.jsonUnsafe({
  choices: [
    {
      message: {
        content: JSON.stringify({
          summary: "A Sunday visit.",
          tags: ["Family", "invented"],
          title: "Visit my parents",
        }),
      },
    },
  ],
});

const expectingFamilyPrompt = Effect.gen(function* chatWithTags() {
  const request = yield* HttpServerRequest.HttpServerRequest;

  const body = yield* Schema.decodeUnknownEffect(
    Schema.Struct({
      messages: Schema.Array(Schema.Struct({ content: Schema.String })),
    })
  )(yield* request.json).pipe(Effect.orDie);

  expect(body.messages[0]?.content).toContain(
    "- Family: Notes about my mother and father"
  );
  expect(body.messages[0]?.content).toContain(
    "- Work: Projects and colleagues"
  );

  return chatReply;
});

const mustNotBeCalled = Effect.succeed(
  HttpServerResponse.text(
    "The classifier was called without any configured tags.",
    { status: 500 }
  )
);

const provider = <E>(
  chat: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    E,
    HttpServerRequest.HttpServerRequest
  >
) =>
  HttpRouter.serve(
    Layer.mergeAll(
      HttpRouter.add(
        "POST",
        "/v1/audio/transcriptions",
        HttpServerResponse.jsonUnsafe({
          language: "en",
          text: "Visit my mother and father on Sunday",
        })
      ),
      HttpRouter.add("POST", "/v1/chat/completions", chat),
      HttpRouter.add(
        "POST",
        "/v1/systemone",
        HttpServerResponse.jsonUnsafe({
          answers: {
            tag_0: { noul: 0.95, type: "noul" },
            tag_1: { noul: 0.1, type: "noul" },
          },
          model: "jev-test-resolved",
        })
      )
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

const appFor = <E>(
  values: (baseUrl: string) => Record<string, string>,
  chat: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    E,
    HttpServerRequest.HttpServerRequest
  >
) =>
  Layer.unwrap(
    Effect.gen(function* provision() {
      const fileSystem = yield* FileSystem.FileSystem;
      const directory = yield* fileSystem.makeTempDirectoryScoped();
      const server = yield* HttpServer.HttpServer;
      const baseUrl = `${HttpServer.formatAddress(server.address)}/v1`;

      return selfHostFromConfig.pipe(
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({
              MURMUR_DATA_DIR: directory,
              MURMUR_TRANSCRIBER_MODEL: "test-stt",
              MURMUR_TRANSCRIBER_URL: baseUrl,
              MURMUR_WORKSPACE: "classifier-test",
              ...values(baseUrl),
            })
          )
        )
      );
    })
  ).pipe(Layer.provide(provider(chat)), Layer.provideMerge(NodeServices.layer));

const capture = Effect.gen(function* captureAndSettle() {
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

it.live("titles a note and files it only under the tags in the vault", () =>
  Effect.gen(function* withTags() {
    yield* familyAndWork;
    const settled = yield* capture;

    expect(settled.state).toBe("ready");
    expect(settled.title).toBe("Visit my parents");
    expect(settled.summary).toBe("A Sunday visit.");
    expect(settled.tags).toEqual(["family"]);
    expect(
      (yield* listTaxonomy.handler({})).tags.map((tag) => tag.tag)
    ).toEqual(["family", "work"]);
  }).pipe(
    Effect.provide(
      appFor(
        (baseUrl) => ({
          MURMUR_CLASSIFIER_MODEL: "chat-test",
          MURMUR_CLASSIFIER_URL: baseUrl,
        }),
        expectingFamilyPrompt
      )
    )
  )
);

it.live(
  "does not classify, and still finishes the note, while there are no tags",
  () =>
    Effect.gen(function* withoutTags() {
      const settled = yield* capture;

      expect(settled.state).toBe("ready");
      expect(settled.transcript).toBe("Visit my mother and father on Sunday");
      expect(settled.title).toBeNull();
      expect(settled.summary).toBeNull();
      expect(settled.tags).toEqual([]);
      expect((yield* listTaxonomy.handler({})).tags).toEqual([]);
    }).pipe(
      Effect.provide(
        appFor(
          (baseUrl) => ({
            MURMUR_CLASSIFIER_MODEL: "chat-test",
            MURMUR_CLASSIFIER_URL: baseUrl,
          }),
          mustNotBeCalled
        )
      )
    )
);

it.live("titles Jev notes, with tags from the vault", () =>
  Effect.gen(function* jevTitles() {
    yield* familyAndWork;
    const settled = yield* capture;

    expect(settled.state).toBe("ready");
    expect(settled.title).toBe("Visit my parents");
    expect(settled.tags).toEqual(["family"]);
  }).pipe(
    Effect.provide(
      appFor(
        (baseUrl) => ({
          MURMUR_CLASSIFIER_MODEL: "chat-test",
          MURMUR_CLASSIFIER_URL: baseUrl,
          MURMUR_JEV_MODEL: "jev-test",
          MURMUR_JEV_THRESHOLD: "0.8",
          MURMUR_JEV_URL: baseUrl,
        }),
        expectingFamilyPrompt
      )
    )
  )
);
