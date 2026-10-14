import { NodeHttpServer, NodeServices } from "@effect/platform-node";
import { describe, expect, it } from "@effect/vitest";
import { Approval } from "@murmur/capability";
import { DeviceIdSchema, issueDeviceToken, revokeDevice } from "@murmur/core";
import { Effect, FileSystem, Layer, Schema } from "effect";
import {
  HttpClient,
  HttpClientRequest,
  HttpRouter,
  HttpServer,
} from "effect/http";

import { DEFAULT_WORKSPACE, selfHostLayer } from "../src/self-host.js";
import { LOOPBACK_HOST, routes, serverLayer } from "../src/surfaces.js";

const decodeOpenApi = Schema.decodeUnknownSync(
  Schema.Struct({ paths: Schema.Record(Schema.String, Schema.Unknown) })
);

const decodeCapture = Schema.decodeUnknownSync(
  Schema.Struct({
    duplicate: Schema.Boolean,
    note: Schema.Struct({
      byteLength: Schema.Int,
      deviceId: Schema.NullOr(Schema.String),
      id: Schema.String,
      state: Schema.String,
    }),
  })
);

const wav = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0]);

const key = "6f1e7c3d-8a4b-4c2d-9e4f-5a6b0199a3b2";

const uploadOf = (token: string, body: Uint8Array) =>
  HttpClientRequest.post(
    `/notes?idempotencyKey=${key}&contentType=audio%2Fwav&recordedAt=1760000000000`
  ).pipe(
    HttpClientRequest.bearerToken(token),
    HttpClientRequest.bodyUint8Array(body, "audio/wav")
  );

const tempSelfHost = Layer.unwrap(
  Effect.gen(function* tempSelfHost() {
    const fileSystem = yield* FileSystem.FileSystem;
    const directory = yield* fileSystem.makeTempDirectoryScoped();

    return selfHostLayer({ directory, workspace: DEFAULT_WORKSPACE });
  })
);

const AppLayer = HttpRouter.serve(routes, {
  disableListenLog: true,
  disableLogger: true,
}).pipe(
  Layer.provideMerge(NodeHttpServer.layerTest),
  Layer.provideMerge(tempSelfHost),
  Layer.provideMerge(NodeServices.layer)
);

const mintToken = issueDeviceToken
  .handler({ name: "desk dictaphone" })
  .pipe(Effect.provide(Approval.allowAll));

describe("serve", () => {
  it.effect("binds to the loopback interface by default", () =>
    Effect.gen(function* bindsLoopback() {
      const server = yield* HttpServer.HttpServer;

      expect(HttpServer.formatAddress(server.address)).toContain(
        `//${LOOPBACK_HOST}:`
      );
    }).pipe(Effect.provide(serverLayer(0)))
  );

  it.effect("publishes the OpenAPI document and the docs page", () =>
    Effect.gen(function* publishesDocs() {
      const openapi = yield* HttpClient.get("/openapi.json");
      expect(openapi.status).toBe(200);
      const document = decodeOpenApi(yield* openapi.json);
      expect(Object.keys(document.paths)).toEqual(
        expect.arrayContaining(["/notes", "/notes/{noteId}", "/listNotes"])
      );
      expect(Object.keys(document.paths)).not.toContain("/issueDeviceToken");

      const docs = yield* HttpClient.get("/docs");
      expect(docs.status).toBe(200);
    }).pipe(Effect.provide(AppLayer))
  );

  it.effect("refuses requests without a valid device token", () =>
    Effect.gen(function* refusesAnonymous() {
      const anonymous = yield* HttpClient.get("/notes/anything/audio");

      const forged = yield* HttpClient.execute(
        uploadOf(`mm1.default.${key}.${"0".repeat(64)}`, wav)
      );

      expect(anonymous.status).toBe(401);
      expect(forged.status).toBe(401);
    }).pipe(Effect.provide(AppLayer))
  );

  it.effect(
    "uploads raw audio, replays idempotently, and reads the note and audio back",
    () =>
      Effect.gen(function* deviceRoundTrip() {
        const { deviceId, token } = yield* mintToken;

        const first = decodeCapture(
          yield* (yield* HttpClient.execute(uploadOf(token, wav))).json
        );

        const replay = decodeCapture(
          yield* (yield* HttpClient.execute(uploadOf(token, wav))).json
        );

        expect(first.duplicate).toBe(false);
        expect(first.note.deviceId).toBe(deviceId);
        expect(first.note.byteLength).toBe(wav.byteLength);
        expect(first.note.state).toBe("captured");
        expect(replay).toEqual({ duplicate: true, note: first.note });

        const audio = yield* HttpClient.execute(
          HttpClientRequest.get(`/notes/${first.note.id}/audio`).pipe(
            HttpClientRequest.bearerToken(token)
          )
        );

        expect(audio.status).toBe(200);
        expect(audio.headers["content-type"]).toContain("audio/wav");
        expect(new Uint8Array(yield* audio.arrayBuffer)).toEqual(wav);

        const listed = yield* HttpClient.execute(
          HttpClientRequest.post("/listNotes").pipe(
            HttpClientRequest.bearerToken(token),
            HttpClientRequest.bodyJsonUnsafe({ limit: 10 })
          )
        );

        expect(listed.status).toBe(200);
      }).pipe(Effect.provide(AppLayer))
  );

  it.effect("rejects an empty recording with a named failure", () =>
    Effect.gen(function* emptyAudio() {
      const { token } = yield* mintToken;

      const response = yield* HttpClient.execute(
        uploadOf(token, new Uint8Array())
      );

      expect(response.status).toBe(422);
      expect(JSON.stringify(yield* response.json)).toContain("EmptyAudio");
    }).pipe(Effect.provide(AppLayer))
  );

  it.effect("stops honouring a revoked device", () =>
    Effect.gen(function* revoked() {
      const { deviceId, token } = yield* mintToken;

      yield* revokeDevice
        .handler({
          deviceId: yield* Schema.decodeEffect(DeviceIdSchema)(deviceId),
        })
        .pipe(Effect.provide(Approval.allowAll));

      const response = yield* HttpClient.execute(uploadOf(token, wav));

      expect(response.status).toBe(401);
    }).pipe(Effect.provide(AppLayer))
  );
});
