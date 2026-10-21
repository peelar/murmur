import { NodeHttpServer, NodeServices } from "@effect/platform-node";
import { describe, expect, it } from "@effect/vitest";
import { Approval } from "@murmur/capability";
import { DeviceIdSchema, issueDeviceToken, revokeDevice } from "@murmur/core";
import { Effect, FileSystem, Layer, Option, Redacted, Schema } from "effect";
import {
  HttpClient,
  HttpClientRequest,
  HttpRouter,
  HttpServer,
  HttpServerRequest,
} from "effect/http";

import { authenticateBrowser, BrowserConfig } from "../src/browser-auth.js";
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
  it.effect(
    "serves the browser assets without exposing anonymous vault reads",
    () =>
      Effect.gen(function* browserAssets() {
        const page = yield* HttpClient.get("/");
        expect(page.status).toBe(200);
        expect(page.headers["content-type"]).toContain("text/html");
        expect(page.headers["content-security-policy"]).toContain(
          "connect-src 'self'"
        );
        expect(page.headers["content-security-policy"]).toContain(
          "font-src 'self'"
        );
        expect(page.headers["cache-control"]).toBe("no-store");
        const html = yield* page.text;
        expect(html).not.toContain('type="password"');

        const linked = [
          ...html.matchAll(/(?:src|href)="(?<asset>\/assets\/[^"]+)"/gu),
        ].flatMap((match) => match.groups?.asset ?? []);

        expect(linked.some((asset) => asset.endsWith(".js"))).toBe(true);
        expect(linked.some((asset) => asset.endsWith(".css"))).toBe(true);

        for (const asset of linked) {
          const response = yield* HttpClient.get(asset);
          expect(response.status).toBe(200);
          expect(response.headers["cache-control"]).toContain("immutable");
          expect(response.headers["content-type"]).toMatch(
            asset.endsWith(".css") ? /^text\/css/u : /^text\/javascript/u
          );
        }

        const missing = yield* HttpClient.get("/assets/missing.js");
        expect(missing.status).toBe(404);

        const notes = yield* HttpClient.execute(
          HttpClientRequest.post("/listNotes").pipe(
            HttpClientRequest.bodyJsonUnsafe({ limit: 30 })
          )
        );

        expect(notes.status).toBe(401);
      }).pipe(Effect.provide(AppLayer))
  );

  it.effect(
    "uses the server token only for requests from the trusted identity proxy",
    () =>
      Effect.gen(function* proxyAuthentication() {
        const { token, deviceId } = yield* mintToken;

        const config = BrowserConfig.configLayer({
          proxyAddress: "127.0.0.1",
          publicUrl: Option.none(),
          token: Option.some(Redacted.make(token)),
        });

        const proxied = HttpServerRequest.fromWeb(
          new Request("http://murmur/browser/listNotes", {
            headers: { "Tailscale-User-Login": "operator@example.com" },
          })
        ).modify({ remoteAddress: Option.some("::ffff:127.0.0.1") });

        const identity = yield* authenticateBrowser(proxied).pipe(
          Effect.provide(config)
        );

        expect(identity.id).toBe(DEFAULT_WORKSPACE);
        expect(identity.deviceId).toBe(deviceId);

        const lan = proxied.modify({
          remoteAddress: Option.some("192.168.0.5"),
        });

        const refused = yield* authenticateBrowser(lan).pipe(
          Effect.provide(config),
          Effect.flip
        );

        expect(refused._tag).toBe("Unauthenticated");

        const direct = HttpServerRequest.fromWeb(
          new Request("http://murmur/browser/listNotes")
        ).modify({ remoteAddress: Option.some("127.0.0.1") });

        expect(
          (yield* authenticateBrowser(direct).pipe(
            Effect.provide(config),
            Effect.flip
          ))._tag
        ).toBe("Unauthenticated");

        const browserWrite = HttpServerRequest.fromWeb(
          new Request("http://murmur/browser/notes", {
            headers: {
              host: "murmur",
              origin: "http://murmur",
              "tailscale-user-login": "operator@example.com",
            },
            method: "POST",
          })
        ).modify({ remoteAddress: Option.some("127.0.0.1") });

        const authorized = yield* authenticateBrowser(browserWrite).pipe(
          Effect.provide(config)
        );

        expect(authorized.deviceId).toBe(deviceId);

        const crossOrigin = browserWrite.modify({
          headers: {
            ...browserWrite.headers,
            origin: "https://untrusted.example",
          },
        });

        expect(
          (yield* authenticateBrowser(crossOrigin).pipe(
            Effect.provide(config),
            Effect.flip
          ))._tag
        ).toBe("Unauthenticated");

        yield* revokeDevice
          .handler({ deviceId })
          .pipe(Effect.provide(Approval.allowAll));
        expect(
          (yield* authenticateBrowser(proxied).pipe(
            Effect.provide(config),
            Effect.flip
          ))._tag
        ).toBe("Unauthenticated");
      }).pipe(Effect.provide(AppLayer))
  );

  it.effect(
    "keeps the browser projection disabled when no server token is configured",
    () =>
      Effect.gen(function* missingBrowserToken() {
        const proxied = HttpServerRequest.fromWeb(
          new Request("http://murmur/browser/listNotes", {
            headers: { "Tailscale-User-Login": "operator@example.com" },
          })
        ).modify({ remoteAddress: Option.some("127.0.0.1") });

        const failure = yield* authenticateBrowser(proxied).pipe(
          Effect.provide(
            BrowserConfig.configLayer({
              proxyAddress: "127.0.0.1",
              publicUrl: Option.none(),
              token: Option.none(),
            })
          ),
          Effect.flip
        );

        expect(failure._tag).toBe("Unauthenticated");
        const capture = yield* HttpClient.post("/browser/notes");
        expect(capture.status).toBe(401);

        const listing = yield* HttpClient.execute(
          HttpClientRequest.post("/browser/listNotes").pipe(
            HttpClientRequest.bodyJsonUnsafe({ limit: 30 })
          )
        );

        expect(listing.status).toBe(401);
      }).pipe(Effect.provide(AppLayer))
  );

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
