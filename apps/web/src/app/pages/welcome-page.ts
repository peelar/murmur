import { Layer, Redacted, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { SignIn } from "../../client/auth/commands/sign-in.js";
import { Auth } from "../../client/auth/services/auth.js";
import { AcceptInvitation } from "../../client/fonoteka-invitations/commands/accept-invitation.js";
import { DescribeInvitation } from "../../client/fonoteka-invitations/queries/describe-invitation.js";
import { FonotekaInvitations } from "../../client/fonoteka-invitations/services/fonoteka-invitations.js";
import { describeFailure, t } from "../../client/i18n/messages.js";
import { newPasswordField } from "../components/new-password-field.js";
import { AppRoute } from "../routes.js";
import { queryError } from "../settings/settings-parts.js";

const AppNavigation = Router.navigable(AppRoute);

const Secret = Schema.Redacted(Schema.String);

const MAX_NAME = 80;

export const WelcomePageMessage = UiSchema.TaggedEnum({
  ChangedEmail: { value: Schema.String },
  ChangedName: { value: Schema.String },
  ChangedPassword: { value: Secret },
  FailedAcceptInvitation: { reason: Schema.String },
  FailedSignIn: { reason: Schema.String },
  SubmittedForm: {},
  SucceededAcceptInvitation: { email: Schema.String, password: Secret },
  SucceededSignIn: {},
});

export const WelcomePageNoDeps = Html.component({
  message: WelcomePageMessage,
  model: Schema.Struct({
    email: Schema.String,
    error: Schema.NullOr(Schema.String),
    name: Schema.String,
    password: Secret,
    pending: Schema.Boolean,
  }),
  name: "WelcomePage",
  props: Schema.Struct({ token: Schema.String }),
  queries: {
    invitation: {
      args: ({ props }) => ({ payload: { token: props.token } }),
      query: DescribeInvitation,
    },
  },
}).make({
  head: () => [Head.title(t.auth.createAccount)],
  init: () => ({
    email: "",
    error: null,
    name: "",
    password: Redacted.make(""),
    pending: false,
  }),
  update: {
    ChangedEmail: ($, { value }) => $.evolve({ email: value }),
    ChangedName: ($, { value }) => $.evolve({ name: value }),
    ChangedPassword: ($, { value }) => $.evolve({ password: () => value }),
    FailedAcceptInvitation: ($, { reason }) =>
      $.evolve({ error: reason, pending: false }),
    FailedSignIn: ($, { reason }) =>
      $.evolve({ error: reason, pending: false }),
    SubmittedForm: ($) => {
      if ($.model.pending) {
        return $.model;
      }

      const email = AsyncResult.isSuccess($.queries.invitation)
        ? ($.queries.invitation.value.email ?? $.model.email.trim())
        : $.model.email.trim();

      const { password } = $.model;

      return $.evolve({ error: null, pending: true }).run(
        AcceptInvitation.make({
          payload: {
            email,
            name: $.model.name.trim(),
            password: Redacted.value(password),
            token: $.props.token,
          },
        }).pipe(
          Command.match({
            onFailure: (error) =>
              WelcomePageMessage.FailedAcceptInvitation({
                reason: describeFailure(error),
              }),
            onSuccess: () =>
              WelcomePageMessage.SucceededAcceptInvitation({ email, password }),
          })
        )
      );
    },
    SucceededAcceptInvitation: ($, { email, password }) =>
      $.run(
        SignIn.make({ email, password: Redacted.value(password) }).pipe(
          Command.match({
            onFailure: (error) =>
              WelcomePageMessage.FailedSignIn({ reason: error.message }),
            onSuccess: () => WelcomePageMessage.SucceededSignIn(),
          }),
          Command.afterRefetch("10 seconds")
        )
      ),
    SucceededSignIn: ($) =>
      $.evolve({ password: () => Redacted.make("") }).run(
        AppNavigation.Home.replace({ search: { show: "all", tag: [] } }).pipe(
          Command.asNoop
        )
      ),
  },
  view: (h, model) => {
    const invitation = AsyncResult.isSuccess(h.queries.invitation)
      ? h.queries.invitation.value
      : null;

    const invitedEmail = invitation?.email ?? null;

    return h.main.class("auth").children(
      h.div.class("auth-card").children(
        h.h1.class("wordmark").children("Fonoteka"),
        h.p
          .class("auth-note")
          .children(
            invitation?.firstAccount === true
              ? t.auth.firstAccount
              : t.auth.invited
          ),
        h.form
          .class("auth-form")
          .on("submit", WelcomePageMessage.SubmittedForm())
          .children(
            h.label.class("field").children(
              h.span.class("field-label").children(t.auth.name),
              h.input
                .class("field-input")
                .attrs({
                  autocomplete: "name",
                  maxlength: String(MAX_NAME),
                  name: "name",
                  required: "",
                  type: "text",
                })
                .value(model.name)
                .on("input", ({ value }) =>
                  WelcomePageMessage.ChangedName({ value })
                )
            ),
            h.label.class("field").children(
              h.span.class("field-label").children(t.auth.email),
              h.input
                .class("field-input")
                .attrs({
                  autocomplete: "email",
                  name: "email",
                  readonly: invitedEmail === null ? undefined : "",
                  required: "",
                  type: "email",
                })
                .value(invitedEmail ?? model.email)
                .on("input", ({ value }) =>
                  WelcomePageMessage.ChangedEmail({ value })
                )
            ),
            newPasswordField(h, {
              label: t.auth.password,
              onChange: (value) =>
                WelcomePageMessage.ChangedPassword({ value }),
              value: model.password,
            }),
            h.p
              .class("form-error")
              .attr("role", "alert")
              .children(model.error ?? queryError(h.queries.invitation) ?? ""),
            h.button
              .class("button primary")
              .attr("type", "submit")
              .disabled(model.pending)
              .children(
                model.pending ? t.auth.creatingAccount : t.auth.createAccount
              )
          )
      )
    );
  },
});

export const WelcomePage = WelcomePageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      Layer.mergeAll(AcceptInvitation.layer, DescribeInvitation.layer).pipe(
        Layer.provide(FonotekaInvitations.layer)
      ),
      SignIn.layer.pipe(Layer.provide(Auth.layer))
    )
  )
);
