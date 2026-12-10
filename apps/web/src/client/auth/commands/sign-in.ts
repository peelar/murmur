import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { AuthUnavailable } from "../../domain/auth-unavailable.js";
import { NotesTag } from "../../domain/note.js";
import { SessionTag } from "../../domain/session.js";
import { SignInRefused } from "../../domain/sign-in-refused.js";
import { TaxonomyTag } from "../../domain/taxonomy.js";
import { Auth } from "../services/auth.js";

export class SignIn extends Command.Service<SignIn>()("auth/sign-in", {
  args: { email: Schema.String, password: Schema.String },
  error: Schema.Union([AuthUnavailable, SignInRefused]),
  invalidates: () => [SessionTag, NotesTag, TaxonomyTag],
  success: Schema.Void,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* signIn() {
      const auth = yield* Auth;

      return (credentials) => auth.signIn(credentials);
    })
  );
}
