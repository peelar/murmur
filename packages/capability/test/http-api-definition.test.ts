import { describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, Path, Schema } from "effect";
import {
  Etag,
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
  HttpPlatform,
  HttpRouter,
} from "effect/http";
import type { HttpServerRequest } from "effect/http";
import { HttpApiBuilder, HttpApiClient } from "effect/http-api";

import {
  defineContract,
  defineHttpApi,
  implement,
  implementHttpApi,
} from "../src/index.js";
import { NotFound } from "./fixtures.js";
import { Caller } from "./http-hooks.js";

const TestServices = Layer.mergeAll(
  Path.layer,
  Etag.layerWeak,
  HttpPlatform.layer
).pipe(Layer.provideMerge(FileSystem.layerNoop({})));

const findContract = defineContract("find", {
  description: "Read one item the caller can see",
  failure: NotFound,
  http: { method: "GET", path: "/items/:item" },
  input: Schema.Struct({ item: Schema.String }),
  output: Schema.Struct({ item: Schema.String, owner: Schema.String }),
});

const storeContract = defineContract("store", {
  description: "Store raw bytes under a name",
  failure: Schema.Never,
  http: {
    body: { contentType: "application/octet-stream", field: "bytes" },
    method: "POST",
    path: "/items",
  },
  input: Schema.Struct({ bytes: Schema.Uint8Array, name: Schema.String }),
  output: Schema.Struct({ name: Schema.String, size: Schema.Finite }),
});

class SignedOut extends Schema.TaggedError<SignedOut>()(
  "SignedOut",
  { reason: Schema.String },
  { httpApiStatus: 401 }
) {}

const callerFrom = (request: HttpServerRequest.HttpServerRequest) => {
  const name = request.headers["x-caller"];

  return name === undefined
    ? Effect.fail(new SignedOut({ reason: "Send x-caller" }))
    : Effect.succeed({ name });
};

const find = implement(findContract, ({ item }) =>
  item === "nobody"
    ? Effect.fail(new NotFound({ name: item }))
    : Caller.use((caller) => Effect.succeed({ item, owner: caller.name }))
);

const store = implement(storeContract, ({ bytes, name }) =>
  Effect.succeed({ name, size: bytes.length })
);

const definition = defineHttpApi("DefinedApi", [findContract, storeContract], {
  guards: [{ failure: SignedOut, tag: Caller }],
  prefix: "/defined",
});

const implemented = implementHttpApi(definition, [find, store], {
  provide: [callerFrom],
});

const clientOver = (
  handler: (request: Request) => Promise<Response>,
  caller: string | undefined
) =>
  HttpClient.make((request) =>
    HttpClientRequest.toWeb(
      caller === undefined
        ? request
        : HttpClientRequest.setHeader(request, "x-caller", caller)
    ).pipe(
      Effect.orDie,
      // oxlint-disable-next-line typescript/promise-function-async -- HttpRouter exposes a Promise API for this in-memory web handler test.
      Effect.flatMap((web) => Effect.promise(() => handler(web))),
      Effect.map((response) => HttpClientResponse.fromWeb(request, response))
    )
  );

const definedClient = (caller?: string) =>
  Effect.gen(function* connected() {
    const { dispose, handler } = HttpRouter.toWebHandler(
      HttpApiBuilder.layer(implemented.api).pipe(
        Layer.provide(implemented.layer),
        Layer.provide(TestServices)
      ),
      { disableLogger: true }
    );

    yield* Effect.addFinalizer(() => Effect.promise(dispose));

    return yield* HttpApiClient.make(definition.api, {
      baseUrl: "http://localhost",
    }).pipe(
      Effect.provideService(HttpClient.HttpClient, clientOver(handler, caller))
    );
  });

describe("defineHttpApi and implementHttpApi", () => {
  it.effect(
    "a client built from the definition alone reads what the implementation serves",
    () =>
      Effect.gen(function* agreed() {
        const client = yield* definedClient("rat");

        const found = yield* client.capabilities.find({
          params: { item: "a" },
          query: {},
        });

        const stored = yield* client.capabilities.store({
          payload: new Uint8Array([1, 2, 3]),
          query: { name: "three" },
        });

        expect([found, stored]).toEqual([
          { item: "a", owner: "rat" },
          { name: "three", size: 3 },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "the client decodes the contract's failure and the guard's refusal as typed values",
    () =>
      Effect.gen(function* refused() {
        const signedIn = yield* definedClient("rat");
        const anonymous = yield* definedClient();

        const missing = yield* signedIn.capabilities
          .find({ params: { item: "nobody" }, query: {} })
          .pipe(Effect.flip);

        const unauthenticated = yield* anonymous.capabilities
          .find({ params: { item: "a" }, query: {} })
          .pipe(Effect.flip);

        expect([missing, unauthenticated]).toEqual([
          new NotFound({ name: "nobody" }),
          new SignedOut({ reason: "Send x-caller" }),
        ]);
      }).pipe(Effect.scoped)
  );

  it("refuses capabilities that do not implement the definition's contracts in order", () => {
    expect(() =>
      // @ts-expect-error -- the capabilities must implement the definition's contracts in the same order.
      implementHttpApi(definition, [store, find], {
        provide: [callerFrom],
      })
    ).toThrow("DefinedApi defines find, store");
  });

  it("refuses a provide list that does not cover every guard", () => {
    expect(() =>
      implementHttpApi(definition, [find, store], {
        // @ts-expect-error -- one provide function per declared guard.
        provide: [],
      })
    ).toThrow("declares 1 guards");
  });
});
