import { NodeHttpServer } from "@effect/platform-node";
import { describe, expect, it } from "@effect/vitest";
import { Approval } from "@fonoteka/capability";
import {
  Forbidden,
  IdempotencyKeySchema,
  invitePerson,
  NoteIdSchema,
  NoteNotFound,
} from "@fonoteka/core";
import type { Role } from "@fonoteka/core";
import { ListPeople } from "@fonoteka/web/client/fonoteka-admin/queries/list-people";
import { FonotekaAdmin } from "@fonoteka/web/client/fonoteka-admin/services/fonoteka-admin";
import { CaptureNote } from "@fonoteka/web/client/fonoteka-browser/commands/capture-note";
import { DeleteNote } from "@fonoteka/web/client/fonoteka-browser/commands/delete-note";
import { GetNote } from "@fonoteka/web/client/fonoteka-browser/queries/get-note";
import { GetNoteAudio } from "@fonoteka/web/client/fonoteka-browser/queries/get-note-audio";
import { ListNotes } from "@fonoteka/web/client/fonoteka-browser/queries/list-notes";
import { FonotekaBrowser } from "@fonoteka/web/client/fonoteka-browser/services/fonoteka-browser";
import { AcceptInvitation } from "@fonoteka/web/client/fonoteka-invitations/commands/accept-invitation";
import { FonotekaInvitations } from "@fonoteka/web/client/fonoteka-invitations/services/fonoteka-invitations";
import { ConfigProvider, Effect, FileSystem, Layer, Schema } from "effect";
import {
  HttpClient,
  HttpClientRequest,
  HttpRouter,
  HttpServer,
} from "effect/http";
import { Query } from "effect/ui";

import { nodePlatform } from "../src/node-platform.js";
import { DEFAULT_WORKSPACE, selfHostLayer } from "../src/self-host.js";
import { routes } from "../src/surfaces.js";
import { testAuth } from "./fixtures.js";

const PASSWORD = "correct horse battery";

const WAV = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0]);

const MISSING_NOTE = "01900000-0000-7000-8000-000000000000";

const app = Layer.unwrap(
  Effect.gen(function* foundations() {
    const fs = yield* FileSystem.FileSystem;
    const directory = yield* fs.makeTempDirectoryScoped();

    return HttpRouter.serve(routes, {
      disableListenLog: true,
      disableLogger: true,
    }).pipe(
      Layer.provideMerge(NodeHttpServer.layerTest),
      Layer.provideMerge(
        selfHostLayer({
          authSecret: testAuth.secret,
          directory,
          workspace: DEFAULT_WORKSPACE,
        })
      ),
      Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({})))
    );
  })
).pipe(Layer.provideMerge(nodePlatform));

const originOf = Effect.gen(function* originOf() {
  const server = yield* HttpServer.HttpServer;
  const address = new URL(HttpServer.formatAddress(server.address));

  address.hostname = "127.0.0.1";

  return address.origin;
});

const sameOrigin = (cookie?: string) =>
  Layer.effect(
    HttpClient.HttpClient,
    Effect.gen(function* sessionClient() {
      const origin = yield* originOf;
      const client = yield* HttpClient.HttpClient;

      return HttpClient.mapRequest(client, (request) => {
        const withOrigin = HttpClientRequest.setHeader(
          request,
          "origin",
          origin
        );

        return cookie === undefined
          ? withOrigin
          : HttpClientRequest.setHeader(withOrigin, "cookie", cookie);
      });
    })
  );

const signIn = Effect.fn("signIn")(function* signIn(email: string) {
  const origin = yield* originOf;

  const response = yield* HttpClient.execute(
    HttpClientRequest.post("/api/auth/sign-in/email").pipe(
      HttpClientRequest.setHeader("origin", origin),
      HttpClientRequest.bodyJsonUnsafe({ email, password: PASSWORD })
    )
  );

  return (response.headers["set-cookie"] ?? "")
    .split(/,(?=\s*[^\s;=]+=)/u)
    .map((cookie) => cookie.split(";")[0]?.trim() ?? "")
    .join("; ");
});

const join = Effect.fn("join")(function* join(role: Role, email: string) {
  const { token } = yield* invitePerson
    .handler({ email, role })
    .pipe(Effect.provide(Approval.allowAll));

  const person = yield* AcceptInvitation.make({
    payload: {
      email,
      name: email.split("@")[0] ?? email,
      password: PASSWORD,
      token,
    },
  }).effect.pipe(
    Effect.provide(
      AcceptInvitation.layer.pipe(
        Layer.provide(FonotekaInvitations.layer),
        Layer.provide(sameOrigin())
      )
    )
  );

  return { cookie: yield* signIn(email), person };
});

const browserSession = (cookie: string) =>
  Layer.mergeAll(
    CaptureNote.layer,
    DeleteNote.layer,
    GetNote.layer,
    GetNoteAudio.layer,
    ListNotes.layer,
    Query.layer()
  ).pipe(
    Layer.provide(FonotekaBrowser.layer),
    Layer.provide(sameOrigin(cookie))
  );

const adminSession = (cookie: string) =>
  Layer.mergeAll(ListPeople.layer, Query.layer()).pipe(
    Layer.provide(FonotekaAdmin.layer),
    Layer.provide(sameOrigin(cookie))
  );

describe("the web client derived from the browser API definitions", () => {
  it.effect(
    "captures raw audio, reads the note and its audio back, lists it, and deletes it",
    () =>
      Effect.gen(function* roundTrip() {
        const { cookie } = yield* join("admin", "ada@example.com");

        yield* Effect.gen(function* signedIn() {
          const captured = yield* CaptureNote.make({
            payload: WAV,
            query: {
              contentType: "audio/wav",
              idempotencyKey: yield* Schema.decodeEffect(IdempotencyKeySchema)(
                "6f1e7c3d-8a4b-4c2d-9e4f-5a6b0199a3b2"
              ),
              recordedAt: 1_760_000_000_000,
            },
          }).effect;

          const noteId = captured.note.id;
          const read = yield* GetNote.get({ params: { noteId }, query: {} });
          const listed = yield* ListNotes.get({ payload: { limit: 10 } });

          const audio = yield* GetNoteAudio.get({
            params: { noteId },
            query: {},
          });

          const deleted = yield* DeleteNote.make({
            params: { noteId },
            query: {},
          }).effect;

          expect({
            audio: [...audio],
            deleted,
            duplicate: captured.duplicate,
            listed: listed.notes.map((note) => note.id),
            read: read.id,
          }).toEqual({
            audio: [...WAV],
            deleted: { deleted: true },
            duplicate: false,
            listed: [noteId],
            read: noteId,
          });
        }).pipe(Effect.provide(browserSession(cookie)));
      }).pipe(Effect.provide(app))
  );

  it.effect("decodes a missing note as the contract's typed NoteNotFound", () =>
    Effect.gen(function* missing() {
      const { cookie } = yield* join("member", "grace@example.com");

      const noteId = yield* Schema.decodeEffect(NoteIdSchema)(MISSING_NOTE);

      const failure = yield* GetNote.get({
        params: { noteId },
        query: {},
      }).pipe(Effect.flip, Effect.provide(browserSession(cookie)));

      expect(failure).toBeInstanceOf(NoteNotFound);
      expect(failure).toMatchObject({ noteId: MISSING_NOTE });
    }).pipe(Effect.provide(app))
  );

  it.effect(
    "lists people for an admin and decodes a member's refusal as the guard's typed Forbidden",
    () =>
      Effect.gen(function* admin() {
        const ada = yield* join("admin", "ada@example.com");
        const grace = yield* join("member", "grace@example.com");

        const people = yield* ListPeople.get({ query: {} }).pipe(
          Effect.provide(adminSession(ada.cookie))
        );

        const refused = yield* ListPeople.get({ query: {} }).pipe(
          Effect.flip,
          Effect.provide(adminSession(grace.cookie))
        );

        expect(people.people.map((person) => person.id).toSorted()).toEqual(
          [ada.person.id, grace.person.id].toSorted()
        );
        expect(refused).toBeInstanceOf(Forbidden);
      }).pipe(Effect.provide(app))
  );
});
