import { Layer, Redacted, Schema } from "effect";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { ResetPassword } from "../../client/fonoteka-invitations/commands/reset-password.js";
import { FonotekaInvitations } from "../../client/fonoteka-invitations/services/fonoteka-invitations.js";
import { describeFailure, t } from "../../client/i18n/messages.js";
import { newPasswordField } from "../components/new-password-field.js";
import { AppRoute } from "../routes.js";

const AppNavigation = Router.navigable(AppRoute);

const Secret = Schema.Redacted(Schema.String);

export const ResetPasswordPageMessage = UiSchema.TaggedEnum({
  ChangedPassword: { value: Secret },
  FailedResetPassword: { reason: Schema.String },
  SubmittedForm: {},
  SucceededResetPassword: {},
});

export const ResetPasswordPageNoDeps = Html.component({
  message: ResetPasswordPageMessage,
  model: Schema.Struct({
    error: Schema.NullOr(Schema.String),
    password: Secret,
    pending: Schema.Boolean,
  }),
  name: "ResetPasswordPage",
  props: Schema.Struct({ token: Schema.String }),
}).make({
  head: () => [Head.title(t.auth.setPassword)],
  init: () => ({ error: null, password: Redacted.make(""), pending: false }),
  update: {
    ChangedPassword: ($, { value }) => $.evolve({ password: () => value }),
    FailedResetPassword: ($, { reason }) =>
      $.evolve({ error: reason, pending: false }),
    SubmittedForm: ($) =>
      $.model.pending
        ? $.model
        : $.evolve({ error: null, pending: true }).run(
            ResetPassword.make({
              payload: {
                password: Redacted.value($.model.password),
                token: $.props.token,
              },
            }).pipe(
              Command.match({
                onFailure: (error) =>
                  ResetPasswordPageMessage.FailedResetPassword({
                    reason: describeFailure(error),
                  }),
                onSuccess: () =>
                  ResetPasswordPageMessage.SucceededResetPassword(),
              }),
              Command.afterRefetch("10 seconds")
            )
          ),
    SucceededResetPassword: ($) =>
      $.evolve({ password: () => Redacted.make("") }).run(
        AppNavigation.Home.replace({ search: { show: "all", tag: [] } }).pipe(
          Command.asNoop
        )
      ),
  },
  view: (h, model) =>
    h.main.class("auth").children(
      h.div.class("auth-card").children(
        h.h1.class("wordmark").children("Fonoteka"),
        h.p.class("auth-note").children(t.auth.resetLede),
        h.form
          .class("auth-form")
          .on("submit", ResetPasswordPageMessage.SubmittedForm())
          .children(
            newPasswordField(h, {
              label: t.auth.newPassword,
              onChange: (value) =>
                ResetPasswordPageMessage.ChangedPassword({ value }),
              value: model.password,
            }),
            h.p
              .class("form-error")
              .attr("role", "alert")
              .children(model.error ?? ""),
            h.button
              .class("button primary")
              .attr("type", "submit")
              .disabled(model.pending)
              .children(model.pending ? t.auth.saving : t.auth.setPassword)
          )
      )
    ),
});

export const ResetPasswordPage = ResetPasswordPageNoDeps.pipe(
  Component.provide(
    ResetPassword.layer.pipe(Layer.provide(FonotekaInvitations.layer))
  )
);
