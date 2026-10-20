import {
  authenticateBearer,
  ConfigService,
  Unauthenticated,
} from "@murmur/core";
import { Config, Effect, Option, Redacted, Schema } from "effect";
import type { HttpServerRequest } from "effect/http";

export class BrowserConfig extends ConfigService.Service<BrowserConfig>()(
  "@murmur/cli/BrowserConfig",
  {
    proxyAddress: Config.String("MURMUR_WEB_PROXY_ADDRESS").pipe(
      Config.withDefault("127.0.0.1")
    ),
    publicUrl: Config.schema(
      Schema.URLFromString.check(
        Schema.makeFilter((url) =>
          url.protocol === "https:"
            ? undefined
            : "MURMUR_WEB_URL must use HTTPS"
        )
      ),
      "MURMUR_WEB_URL"
    ).pipe(Config.option),
    token: Config.Redacted("MURMUR_WEB_TOKEN").pipe(Config.option),
  }
) {}

export const authenticateBrowser = Effect.fn("authenticateBrowser")(
  function* authenticateBrowser(request: HttpServerRequest.HttpServerRequest) {
    const config = yield* BrowserConfig;

    const peer = Option.getOrElse(request.remoteAddress, () => "").replace(
      /^::ffff:/u,
      ""
    );

    if (
      peer !== config.proxyAddress ||
      (request.headers["tailscale-user-login"] ?? "") === ""
    ) {
      return yield* new Unauthenticated({
        reason: "Open Murmur through its Tailscale Serve address.",
      });
    }

    const expectedOrigin = Option.match(config.publicUrl, {
      onNone: () =>
        `${request.headers["x-forwarded-proto"] ?? "http"}://${request.headers.host ?? ""}`,
      onSome: (url) => url.origin,
    });

    if (
      request.method !== "GET" &&
      request.method !== "HEAD" &&
      request.headers.origin !== expectedOrigin
    ) {
      return yield* new Unauthenticated({
        reason: "Open the notes page and send requests from the same origin.",
      });
    }

    if (Option.isNone(config.token)) {
      return yield* new Unauthenticated({
        reason:
          "Set MURMUR_WEB_TOKEN on the server to enable the notes browser.",
      });
    }

    return yield* authenticateBearer(
      `Bearer ${Redacted.value(config.token.value)}`
    );
  }
);
