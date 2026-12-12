import {
  authenticateSession,
  ConfigService,
  Forbidden,
  requireAdmin,
  Unauthenticated,
} from "@fonoteka/core";
import type { Caller } from "@fonoteka/core";
import { Config, Effect, Option, Schema } from "effect";
import type { HttpServerRequest } from "effect/http";

import { ServedWorkspace } from "./served-workspace.js";

export class BrowserConfig extends ConfigService.Service<BrowserConfig>()(
  "@fonoteka/cli/BrowserConfig",
  {
    publicUrl: Config.schema(
      Schema.URLFromString.check(
        Schema.makeFilter((url) =>
          url.protocol === "https:"
            ? undefined
            : "FONOTEKA_WEB_URL must use HTTPS"
        )
      ),
      "FONOTEKA_WEB_URL"
    ).pipe(Config.option),
  }
) {}

const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);

const sameOrigin = Effect.fn("sameOrigin")(function* sameOrigin(
  request: HttpServerRequest.HttpServerRequest
) {
  const config = yield* BrowserConfig;

  const expectedOrigin = Option.match(config.publicUrl, {
    onNone: () =>
      `${request.headers["x-forwarded-proto"] ?? "http"}://${request.headers.host ?? ""}`,
    onSome: (url) => url.origin,
  });

  if (
    !SAFE_METHODS.has(request.method) &&
    request.headers.origin !== expectedOrigin
  ) {
    return yield* new Unauthenticated({
      reason: "Open the notes page and send requests from the same origin.",
    });
  }

  return request;
});

export const authenticateBrowser = Effect.fn("authenticateBrowser")(
  function* authenticateBrowser(request: HttpServerRequest.HttpServerRequest) {
    yield* sameOrigin(request);

    return yield* authenticateSession(
      yield* ServedWorkspace,
      new Headers(request.headers)
    );
  }
);

export const authenticateAdmin = Effect.fn("authenticateAdmin")(
  function* authenticateAdmin(request: HttpServerRequest.HttpServerRequest) {
    const caller = yield* authenticateBrowser(request).pipe(
      Effect.mapError((refused) => new Forbidden({ reason: refused.reason }))
    );

    return yield* requireAdmin(caller);
  }
);

export const invitationGuest = Effect.fn("invitationGuest")(
  function* invitationGuest(request: HttpServerRequest.HttpServerRequest) {
    yield* sameOrigin(request);

    return {
      deviceId: null,
      id: yield* ServedWorkspace,
      person: null,
      role: "member",
    } satisfies Caller;
  }
);
