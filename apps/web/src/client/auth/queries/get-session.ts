import { Effect, Schema } from "effect";
import { Query } from "effect/ui";

import { AuthUnavailable } from "../../domain/auth-unavailable.js";
import { SessionSchema, SessionTag } from "../../domain/session.js";
import { Auth } from "../services/auth.js";

export class GetSession extends Query.Service<GetSession>()(
  "auth/get-session",
  {
    error: AuthUnavailable,
    staleTime: "1 minute",
    success: Schema.NullOr(SessionSchema),
    tags: [SessionTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* getSession() {
      const auth = yield* Auth;

      return () => auth.session;
    })
  );
}
