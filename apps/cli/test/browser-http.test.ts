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

const RemovalResult = Schema.Struct({ deleted: Schema.Boolean });

it.effect(
  "deletes a note over the browser projection only for an identified, same-origin request",
  () =>
    Effect.gen(function* browserDelete() {
      const { token } = yield* issueDeviceToken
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

      yield* Effect.gen(function* deletesOverHttp() {
        const server = yield* HttpServer.HttpServer;
        const identity = { "tailscale-user-login": "operator@example.com" };

        const remove = (headers: Readonly<Record<string, string>>) =>
          HttpClient.execute(
            HttpClientRequest.make("DELETE")(`/browser/notes/${note.id}`).pipe(
              HttpClientRequest.setHeaders(headers)
            )
          );

        const read = HttpClient.execute(
          HttpClientRequest.get(`/browser/notes/${note.id}`).pipe(
            HttpClientRequest.setHeaders(identity)
          )
        );

        const origin = originFor(server);

        expect((yield* remove(identity)).status).toBe(401);
        expect(
          (yield* remove({ ...identity, origin: "https://untrusted.example" }))
            .status
        ).toBe(401);
        expect(
          (yield* HttpClient.execute(
            HttpClientRequest.make("DELETE")(`/browser/notes/${note.id}`)
          )).status
        ).toBe(401);
        expect((yield* read).status).toBe(200);

        const removed = yield* remove({ ...identity, origin });

        expect(removed.status).toBe(200);
        expect(
          (yield* Schema.decodeUnknownEffect(RemovalResult)(
            yield* removed.json
          )).deleted
        ).toBe(true);
        const missing = yield* read;

        expect(missing.status).toBe(422);
        expect(
          (yield* Schema.decodeUnknownEffect(
            Schema.Struct({ _tag: Schema.String })
          )(yield* missing.json))._tag
        ).toBe("NoteNotFound");

        const again = yield* remove({ ...identity, origin });

        expect(
          (yield* Schema.decodeUnknownEffect(RemovalResult)(yield* again.json))
            .deleted
        ).toBe(false);
      }).pipe(Effect.provide(browserServer(token)));
    }).pipe(Effect.provide(foundations))
);

it.effect("never offers deletion to devices", () =>
  Effect.gen(function* devicesCannotDelete() {
    const { token } = yield* issueDeviceToken
      .handler({ name: "dictaphone" })
      .pipe(Effect.provide(Approval.allowAll));

    const { note } = yield* captureNote.handler({
      audio: Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0]),
      contentType: "audio/wav",
      idempotencyKey: yield* Schema.decodeEffect(IdempotencyKeySchema)(
        "6f1e7c3d-8a4b-4c2d-9e4f-5a6b0199a3b2"
      ),
      recordedAt: 1_760_000_000_000,
    });

    yield* Effect.gen(function* deviceAttempt() {
      const attempt = yield* HttpClient.execute(
        HttpClientRequest.make("DELETE")(`/notes/${note.id}`).pipe(
          HttpClientRequest.bearerToken(token)
        )
      );

      const still = yield* HttpClient.execute(
        HttpClientRequest.get(`/notes/${note.id}`).pipe(
          HttpClientRequest.bearerToken(token)
        )
      );

      expect(attempt.status).toBe(404);
      expect(still.status).toBe(200);
    }).pipe(Effect.provide(browserServer(token)));
  }).pipe(Effect.provide(foundations))
);

const save = (
  headers: Readonly<Record<string, string>>,
  tags: readonly { readonly description: string; readonly name: string }[]
) =>
  HttpClient.execute(
    HttpClientRequest.make("PUT")("/browser/taxonomy").pipe(
      HttpClientRequest.setHeaders(headers),
      HttpClientRequest.bodyJsonUnsafe({ tags })
    )
  );

const TagsResult = Schema.Struct({
  tags: Schema.Array(
    Schema.Struct({
      name: Schema.String,
      tag: Schema.String,
      tone: Schema.String,
    })
  ),
});

it.effect(
  "saves tags over the browser projection only for an identified, same-origin request",
  () =>
    Effect.gen(function* browserTags() {
      const { token } = yield* issueDeviceToken
        .handler({ name: "browser" })
        .pipe(Effect.provide(Approval.allowAll));

      yield* Effect.gen(function* savesOverHttp() {
        const server = yield* HttpServer.HttpServer;
        const origin = originFor(server);
        const identity = { "tailscale-user-login": "operator@example.com" };

        const family = [{ description: "Parents", name: "Family" }];

        expect((yield* save(identity, family)).status).toBe(401);
        expect(
          (yield* save(
            { ...identity, origin: "https://untrusted.example" },
            family
          )).status
        ).toBe(401);

        const saved = yield* save({ ...identity, origin }, [
          ...family,
          { description: "Time outside", name: "Walks" },
        ]);

        expect(saved.status).toBe(200);
        expect(
          (yield* Schema.decodeUnknownEffect(TagsResult)(
            yield* saved.json
          )).tags.map((entry) => `${entry.tag}:${entry.tone}`)
        ).toEqual(["family:1", "walks:2"]);

        const listed = yield* HttpClient.execute(
          HttpClientRequest.get("/browser/taxonomy").pipe(
            HttpClientRequest.setHeaders(identity)
          )
        );

        expect(
          (yield* Schema.decodeUnknownEffect(TagsResult)(yield* listed.json))
            .tags
        ).toHaveLength(2);

        const duplicate = yield* save({ ...identity, origin }, [
          { description: "a", name: "Family" },
          { description: "b", name: "family!" },
        ]);

        expect(duplicate.status).toBe(400);

        const cleared = yield* save({ ...identity, origin }, []);

        expect(
          (yield* Schema.decodeUnknownEffect(TagsResult)(yield* cleared.json))
            .tags
        ).toEqual([]);
      }).pipe(Effect.provide(browserServer(token)));
    }).pipe(Effect.provide(foundations))
);

it.effect("never lets a device change the tags", () =>
  Effect.gen(function* devicesCannotSetTags() {
    const { token } = yield* issueDeviceToken
      .handler({ name: "dictaphone" })
      .pipe(Effect.provide(Approval.allowAll));

    yield* Effect.gen(function* deviceAttempt() {
      const attempt = yield* HttpClient.execute(
        HttpClientRequest.make("PUT")("/taxonomy").pipe(
          HttpClientRequest.bearerToken(token),
          HttpClientRequest.bodyJsonUnsafe({
            tags: [{ description: "x", name: "Family" }],
          })
        )
      );

      expect(attempt.status).toBe(404);
    }).pipe(Effect.provide(browserServer(token)));
  }).pipe(Effect.provide(foundations))
);
