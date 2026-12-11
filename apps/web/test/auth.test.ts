import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http";

import { Auth } from "../src/client/auth/services/auth.js";
import { t } from "../src/client/i18n/messages.js";

const answering = (status: number) =>
  Auth.layer.pipe(
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          Effect.succeed(
            HttpClientResponse.fromWeb(request, new Response(null, { status }))
          )
        )
      )
    )
  );

const unreachable = Auth.layer.pipe(
  Layer.provide(
    Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) =>
        Effect.fail(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.TransportError({ request }),
          })
        )
      )
    )
  )
);

const refusal = (layer: Layer.Layer<Auth>) =>
  Effect.gen(function* signIn() {
    const auth = yield* Auth;

    return yield* auth.signIn({
      email: "ada@example.com",
      password: "correct horse",
    });
  }).pipe(Effect.flip, Effect.provide(layer));

describe("signing in", () => {
  it.effect("says a wrong password is a wrong password", () =>
    Effect.gen(function* wrongPassword() {
      const refused = yield* refusal(answering(401));

      expect(refused.message).toBe(t.errors.signInRefused);
    })
  );

  it.effect("tells a refused address apart from a silent server", () =>
    Effect.gen(function* refusedAddress() {
      const refused = yield* refusal(answering(403));

      expect(refused.message).toBe(t.errors.wrongAddress);
    })
  );

  it.effect("asks to wait after too many attempts", () =>
    Effect.gen(function* tooMany() {
      const refused = yield* refusal(answering(429));

      expect(refused.message).toBe(t.errors.tooManyAttempts);
    })
  );

  it.effect("says the server didn't answer only when it didn't", () =>
    Effect.gen(function* silent() {
      const failed = yield* refusal(unreachable);
      const broken = yield* refusal(answering(502));

      expect(failed.message).toBe(t.errors.serverUnavailable);
      expect(broken.message).toBe(t.errors.httpStatus(502));
    })
  );
});
