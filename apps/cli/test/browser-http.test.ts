import { NodeHttpServer, NodeServices } from "@effect/platform-node";
import { expect, it } from "@effect/vitest";
import { Approval } from "@murmur/capability";
import {
  captureNote,
  IdempotencyKeySchema,
  issueDeviceToken,
  revokeDevice,
} from "@murmur/core";
import { ConfigProvider, Effect, FileSystem, Layer, Schema } from "effect";
import {
  HttpClient,
  HttpClientRequest,
  HttpRouter,
  HttpServer,
} from "effect/http";

import { DEFAULT_WORKSPACE, selfHostLayer } from "../src/self-host.js";
import { routes } from "../src/surfaces.js";

const foundations = Layer.unwrap(
  Effect.gen(function* foundations() {
    const fs = yield* FileSystem.FileSystem;
    const directory = yield* fs.makeTempDirectoryScoped();

    return selfHostLayer({ directory, workspace: DEFAULT_WORKSPACE });
  })
).pipe(Layer.provideMerge(NodeServices.layer));

const browserServer = (token: string) =>
  HttpRouter.serve(routes, {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromUnknown({
          MURMUR_WEB_PROXY_ADDRESS: "127.0.0.1",
          MURMUR_WEB_TOKEN: token,
        })
      )
    )
  );

const originFor = (server: HttpServer.HttpServer["Service"]) => {
  const address = new URL(HttpServer.formatAddress(server.address));

  address.hostname = "127.0.0.1";

  return address.origin;
};

const upload = (requestOrigin?: string) => {
  const request = HttpClientRequest.post(
    "/browser/notes?idempotencyKey=6f1e7c3d-8a4b-4c2d-9e4f-5a6b0199a3b2&contentType=audio%2Fwav&recordedAt=1760000000000"
  ).pipe(
    HttpClientRequest.setHeader("tailscale-user-login", "operator@example.com"),
    HttpClientRequest.bodyUint8Array(
      Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0]),
      "audio/wav"
    )
  );

  return HttpClient.execute(
    requestOrigin === undefined
      ? request
      : request.pipe(HttpClientRequest.setHeader("origin", requestOrigin))
  );
};

it.effect(
  "authenticates browser HTTP reads and rejects absent identity and revoked credentials",
  () =>
    Effect.gen(function* browserReads() {
      const { token, deviceId } = yield* issueDeviceToken
        .handler({ name: "browser" })
        .pipe(Effect.provide(Approval.allowAll));

      const { note } = yield* captureNote.handler({
        audio: Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0]),
        contentType: "audio/wav",
        idempotencyKey: yield* Schema.decodeEffect(IdempotencyKeySchema)(
          "6f1e7c3d-8a4b-4c2d-9e4f-5a6b0199a3b2"
        ),
        recordedAt: 1_760_000_000_000,
      });

      yield* Effect.gen(function* readsOverHttp() {
        const server = yield* HttpServer.HttpServer;

        const headers = {
          origin: originFor(server),
          "tailscale-user-login": "operator@example.com",
        };

        const listing = yield* HttpClient.execute(
          HttpClientRequest.post("/browser/listNotes").pipe(
            HttpClientRequest.setHeaders(headers),
            HttpClientRequest.bodyJsonUnsafe({ limit: 5 })
          )
        );

        const listed = yield* listing.json;
        expect(listing.status, JSON.stringify(listed)).toBe(200);
        expect(JSON.stringify(listed)).toContain(note.id);

        const detail = yield* HttpClient.execute(
          HttpClientRequest.get(`/browser/notes/${note.id}`).pipe(
            HttpClientRequest.setHeaders(headers)
          )
        );

        expect(detail.status).toBe(200);

        const audio = yield* HttpClient.execute(
          HttpClientRequest.get(`/browser/notes/${note.id}/audio`).pipe(
            HttpClientRequest.setHeaders(headers)
          )
        );

        expect(audio.status).toBe(200);
        expect(new Uint8Array(yield* audio.arrayBuffer)).toEqual(
          Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0])
        );
        const anonymous = yield* HttpClient.get(`/browser/notes/${note.id}`);
        expect(anonymous.status).toBe(401);
        const device = yield* HttpClient.get(`/notes/${note.id}`);
        expect(device.status).toBe(401);
        yield* revokeDevice
          .handler({ deviceId })
          .pipe(Effect.provide(Approval.allowAll));

        const revoked = yield* HttpClient.execute(
          HttpClientRequest.get(`/browser/notes/${note.id}`).pipe(
            HttpClientRequest.setHeaders(headers)
          )
        );

        expect(revoked.status).toBe(401);
      }).pipe(Effect.provide(browserServer(token)));
    }).pipe(Effect.provide(foundations))
);

it.effect(
  "captures browser uploads once and rejects missing or cross-site origins",
  () =>
    Effect.gen(function* browserCapture() {
      const { token } = yield* issueDeviceToken
        .handler({ name: "browser" })
        .pipe(Effect.provide(Approval.allowAll));

      yield* Effect.gen(function* capturesOverHttp() {
        const server = yield* HttpServer.HttpServer;
        const origin = originFor(server);

        expect((yield* upload("https://untrusted.example")).status).toBe(401);
        expect((yield* upload()).status).toBe(401);
        const first = yield* upload(origin);
        const firstBody = yield* first.json;
        expect(first.status, JSON.stringify(firstBody)).toBe(200);

        const decode = Schema.decodeUnknownEffect(
          Schema.Struct({
            duplicate: Schema.Boolean,
            note: Schema.Struct({ id: Schema.String }),
          })
        );

        const captured = yield* decode(firstBody);
        expect(captured.duplicate).toBe(false);
        const replay = yield* upload(origin);
        expect(replay.status).toBe(200);
        const repeated = yield* decode(yield* replay.json);
        expect(repeated.duplicate).toBe(true);
        expect(repeated.note.id).toBe(captured.note.id);
      }).pipe(Effect.provide(browserServer(token)));
    }).pipe(Effect.provide(foundations))
);
