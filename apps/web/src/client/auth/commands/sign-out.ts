import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { AuthUnavailable } from "../../domain/auth-unavailable.js";
import { Auth } from "../services/auth.js";

export class SignOut extends Command.Service<SignOut>()("auth/sign-out", {
  error: AuthUnavailable,
  success: Schema.Void,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* signOut() {
      const auth = yield* Auth;

      return () =>
        auth.signOut.pipe(
          Effect.andThen(
            Effect.sync(() => {
              window.location.assign("/");
            })
          )
        );
    })
  );
}
