import { Layer, Redacted, Schema } from "effect";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { SignIn } from "../../client/auth/commands/sign-in.js";
import { Auth } from "../../client/auth/services/auth.js";

const Secret = Schema.Redacted(Schema.String);

export const SignInPageMessage = UiSchema.TaggedEnum({
  ChangedEmail: { value: Schema.String },
  ChangedPassword: { value: Secret },
  FailedSignIn: { reason: Schema.String },
  SubmittedForm: {},
  SucceededSignIn: {},
});

export const SignInPageNoDeps = Html.component({
  message: SignInPageMessage,
  model: Schema.Struct({
    email: Schema.String,
    error: Schema.NullOr(Schema.String),
    password: Secret,
    pending: Schema.Boolean,
  }),
  name: "SignInPage",
}).make({
  head: () => [Head.title("Sign in")],
  init: () => ({
    email: "",
    error: null,
    password: Redacted.make(""),
    pending: false,
  }),
  update: {
    ChangedEmail: ($, { value }) => $.evolve({ email: value }),
    ChangedPassword: ($, { value }) => $.evolve({ password: () => value }),
    FailedSignIn: ($, { reason }) =>
      $.evolve({ error: reason, pending: false }),
    SubmittedForm: ($) =>
      $.model.pending
        ? $.model
        : $.evolve({ error: null, pending: true }).run(
            SignIn.make({
              email: $.model.email.trim(),
              password: Redacted.value($.model.password),
            }).pipe(
              Command.match({
                onFailure: (error) =>
                  SignInPageMessage.FailedSignIn({ reason: error.message }),
                onSuccess: () => SignInPageMessage.SucceededSignIn(),
              })
            )
          ),
    SucceededSignIn: ($) => $.evolve({ pending: false }),
  },
  view: (h, model) =>
    h.main.class("auth").children(
      h.div.class("auth-card").children(
        h.h1.class("wordmark").children("murmur"),
        h.form
          .class("auth-form")
          .on("submit", SignInPageMessage.SubmittedForm())
          .children(
            h.label.class("field").children(
              h.span.class("field-label").children("Email"),
              h.input
                .class("field-input")
                .attrs({
                  autocomplete: "email",
                  name: "email",
                  required: "",
                  type: "email",
                })
                .value(model.email)
                .on("input", ({ value }) =>
                  SignInPageMessage.ChangedEmail({ value })
                )
            ),
            h.label.class("field").children(
              h.span.class("field-label").children("Password"),
              h.input
                .class("field-input")
                .attrs({
                  autocomplete: "current-password",
                  name: "password",
                  required: "",
                  type: "password",
                })
                .value(Redacted.value(model.password))
                .on("input", ({ value }) =>
                  SignInPageMessage.ChangedPassword({
                    value: Redacted.make(value),
                  })
                )
            ),
            h.p
              .class("form-error")
              .attr("role", "alert")
              .children(model.error ?? ""),
            h.button
              .class("button primary")
              .attr("type", "submit")
              .disabled(model.pending)
              .children(model.pending ? "Signing in" : "Sign in")
          ),
        h.p
          .class("auth-note")
          .children(
            "No account? Ask whoever runs this murmur for an invitation link."
          )
      )
    ),
});

export const SignInPage = SignInPageNoDeps.pipe(
  Component.provide(SignIn.layer.pipe(Layer.provide(Auth.layer)))
);
