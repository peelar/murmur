import { Context, Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { AuthUnavailable } from "../../domain/auth-unavailable.js";
import { SessionSchema } from "../../domain/session.js";
import type { Session } from "../../domain/session.js";
import { SignInRefused } from "../../domain/sign-in-refused.js";
import { t } from "../../i18n/messages.js";

const SessionBody = Schema.NullOr(Schema.Struct({ user: SessionSchema }));

const failureReason = (status: number) => {
  if (status === 403) {
    return t.errors.wrongAddress;
  }

  if (status === 429) {
    return t.errors.tooManyAttempts;
  }

  return t.errors.httpStatus(status);
};

const unavailable = (status?: number) =>
  status === undefined
    ? new AuthUnavailable({ reason: t.errors.serverUnavailable })
    : new AuthUnavailable({ reason: failureReason(status), status });

export class Auth extends Context.Service<
  Auth,
  {
    readonly session: Effect.Effect<Session | null, AuthUnavailable>;
    readonly signIn: (credentials: {
      readonly email: string;
      readonly password: string;
    }) => Effect.Effect<void, AuthUnavailable | SignInRefused>;
    readonly signOut: Effect.Effect<void, AuthUnavailable>;
  }
>()("@fonoteka/web/auth") {
  static readonly layer = Layer.effect(
    Auth,
    Effect.gen(function* auth() {
      const client = yield* HttpClient.HttpClient;

      const send = (request: HttpClientRequest.HttpClientRequest) =>
        client.execute(request).pipe(Effect.mapError(() => unavailable()));

      return Auth.of({
        session: send(HttpClientRequest.get("/api/auth/get-session")).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? HttpClientResponse.schemaBodyJson(SessionBody)(response).pipe(
                  Effect.mapError(() => unavailable(response.status))
                )
              : Effect.fail(unavailable(response.status))
          ),
          Effect.map((body) => body?.user ?? null)
        ),
        signIn: (credentials) =>
          send(
            HttpClientRequest.post("/api/auth/sign-in/email").pipe(
              HttpClientRequest.bodyJsonUnsafe(credentials)
            )
          ).pipe(
            Effect.flatMap(
              (
                response
              ): Effect.Effect<void, AuthUnavailable | SignInRefused> => {
                if (response.status === 401) {
                  return Effect.fail(
                    new SignInRefused({
                      reason: t.errors.signInRefused,
                    })
                  );
                }

                return response.status === 200
                  ? Effect.void
                  : Effect.fail(unavailable(response.status));
              }
            )
          ),
        signOut: send(
          HttpClientRequest.post("/api/auth/sign-out").pipe(
            HttpClientRequest.bodyJsonUnsafe({})
          )
        ).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? Effect.void
              : Effect.fail(unavailable(response.status))
          )
        ),
      });
    })
  );
}
