import { describe, expect, it } from "@effect/vitest";
import {
  PasswordResetNotFound,
  PersonSchema,
  WorkspaceIdSchema,
} from "@fonoteka/core";
import { Effect, Schema } from "effect";
import { Router } from "effect/ui";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator, Scene } from "effect/ui/testing";

import { AppNoDeps } from "../src/app/app.js";
import {
  ResetPasswordPage,
  ResetPasswordPageNoDeps,
} from "../src/app/pages/reset-password-page.js";
import { AppRoute } from "../src/app/routes.js";
import { SessionTag } from "../src/client/domain/session.js";
import { ResetPassword } from "../src/client/fonoteka-invitations/commands/reset-password.js";
import { t } from "../src/client/i18n/messages.js";

const token = "b".repeat(64);

const password = HtmlLocator.label(t.auth.newPassword);

const save = HtmlLocator.role("button", { name: t.auth.setPassword });

const saving = HtmlLocator.role("button", { name: t.auth.saving });

const alert = HtmlLocator.role("alert");

const person = Schema.decodeSync(PersonSchema)({
  createdAt: 0,
  email: "ada@example.com",
  id: "019b0000-0000-7000-8000-000000000000",
  name: "Ada",
  role: "member",
});

const notFound = new PasswordResetNotFound({
  workspace: Schema.decodeSync(WorkspaceIdSchema)("home"),
});

describe("the password reset page", () => {
  it.effect("explains the reset and asks for a new password", () =>
    Effect.gen(function* shows() {
      const s = yield* HtmlScene.make(ResetPasswordPageNoDeps, { token });

      s.expect(Locator.text(t.auth.resetLede))
        .toExist()
        .expect(password)
        .toHaveAttributes({
          autocomplete: "new-password",
          maxlength: "128",
          minlength: "12",
        })
        .expect(Locator.text(t.auth.passwordHint(12)))
        .toExist();
    })
  );

  it.effect(
    "sets the password for the link's token, refreshes the session, and replaces the page with the notes",
    () =>
      Effect.gen(function* resets() {
        const s = yield* HtmlScene.make(ResetPasswordPageNoDeps, { token });

        s.type(password, "correct horse battery")
          .click(save)
          .expectExact(ResetPassword);

        const [issued] = s.pending;

        expect(issued?.command.args).toEqual({
          payload: { password: "correct horse battery", token },
        });
        expect(issued?.command.invalidates).toEqual([SessionTag]);
        expect(issued?.command.afterRefetch).toBeDefined();

        s.expect(saving)
          .toBeDisabled()
          .resolve(ResetPassword, person)
          .expectExact(Router.Replace);

        expect(s.pending[0]?.command.args).toEqual({
          route: AppRoute.Home({ search: { show: "all", tag: [] } }),
        });

        s.resolve(Router.Replace, "navigated");
      })
  );

  it.effect("shows why the link was refused and lets the person retry", () =>
    Effect.gen(function* refused() {
      const s = yield* HtmlScene.make(ResetPasswordPageNoDeps, { token });

      s.type(password, "correct horse battery")
        .click(save)
        .fail(ResetPassword, notFound)
        .expect(alert)
        .toHaveText(t.errors.passwordResetNotFound)
        .expect(save)
        .toBeDisabled(false)
        .expect(password)
        .toHaveValue("correct horse battery")
        .click(save)
        .expectExact(ResetPassword)
        .expect(alert)
        .toHaveText("")
        .fail(ResetPassword, notFound);
    })
  );
});

const reset = (view: Parameters<typeof Scene.children>[0]) =>
  Scene.children(view, ResetPasswordPage);

describe("the app at a password reset link", () => {
  const route = AppRoute.Reset({ params: { token } });

  it.effect("shows the reset form whether or not someone is signed in", () =>
    Effect.gen(function* regardless() {
      const s = yield* HtmlScene.make(AppNoDeps, { route });

      s.expectNone();

      expect(reset(s.view)).toHaveLength(1);
      expect(reset(s.view)[0]?.props).toEqual({ token });

      const signedIn = s.loaded("session", {
        email: "grace@example.com",
        id: "019b0000-0000-7000-8000-000000000001",
        name: "Grace",
        role: "admin",
      });

      expect(reset(signedIn.view)).toHaveLength(1);
      expect(reset(s.loaded("session", null).view)).toHaveLength(1);
    })
  );
});
