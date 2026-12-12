import {
  invitePersonContract,
  removePersonContract,
} from "@fonoteka/core/contracts";
import { Layer, Predicate, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";

import { SessionSchema } from "../../client/domain/session.js";
import type { Session } from "../../client/domain/session.js";
import { InvitePerson } from "../../client/fonoteka-admin/commands/invite-person.js";
import { IssuePasswordReset } from "../../client/fonoteka-admin/commands/issue-password-reset.js";
import { RemovePerson } from "../../client/fonoteka-admin/commands/remove-person.js";
import { ListPeople } from "../../client/fonoteka-admin/queries/list-people.js";
import { FonotekaAdmin } from "../../client/fonoteka-admin/services/fonoteka-admin.js";
import { describeFailure, t } from "../../client/i18n/messages.js";
import {
  errorSlot,
  queryError,
  secretBox,
  settingsSection,
} from "./settings-parts.js";

const PersonIdSchema = removePersonContract.input.fields.personId;

const RoleSchema = invitePersonContract.input.fields.role;

export const PeopleSettingsMessage = UiSchema.TaggedEnum({
  ChangedInviteEmail: { value: Schema.String },
  ClickedResetPassword: { personId: PersonIdSchema },
  ClosedRemoveDialog: {},
  ConfirmedRemove: {},
  FailedPeople: { reason: Schema.String },
  FailedRemove: { reason: Schema.String },
  OpenedRemoveDialog: { personId: PersonIdSchema },
  PickedInviteRole: { value: Schema.String },
  SubmittedInviteForm: {},
  SucceededInvite: { path: Schema.String },
  SucceededRemove: {},
  SucceededReset: { path: Schema.String },
});

const linkOf = (path: string) => `${window.location.origin}${path}`;

export const PeopleSettingsNoDeps = Html.component({
  message: PeopleSettingsMessage,
  model: Schema.Struct({
    confirmingRemoval: Schema.NullOr(PersonIdSchema),
    inviteEmail: Schema.String,
    invitePath: Schema.NullOr(Schema.String),
    inviteRole: RoleSchema,
    peopleError: Schema.NullOr(Schema.String),
    removeError: Schema.NullOr(Schema.String),
    removing: Schema.Boolean,
    resetPath: Schema.NullOr(Schema.String),
  }),
  name: "PeopleSettings",
  props: Schema.Struct({ viewer: SessionSchema }),
  queries: {
    people: {
      args: ({ props }) =>
        props.viewer.role === "admin" ? { query: {} } : undefined,
      query: ListPeople,
    },
  },
}).make({
  init: () => ({
    confirmingRemoval: null,
    inviteEmail: "",
    invitePath: null,
    inviteRole: "member" as const,
    peopleError: null,
    removeError: null,
    removing: false,
    resetPath: null,
  }),
  update: {
    ChangedInviteEmail: ($, { value }) => $.evolve({ inviteEmail: value }),
    ClickedResetPassword: ($, { personId }) =>
      $.evolve({ peopleError: null, resetPath: null }).run(
        IssuePasswordReset.make({ params: { personId }, payload: {} }).pipe(
          Command.match({
            onFailure: (error) =>
              PeopleSettingsMessage.FailedPeople({
                reason: describeFailure(error),
              }),
            onSuccess: ({ path }) =>
              PeopleSettingsMessage.SucceededReset({ path }),
          })
        )
      ),
    ClosedRemoveDialog: ($) =>
      $.model.removing
        ? $.model
        : $.evolve({ confirmingRemoval: null, removeError: null }),
    ConfirmedRemove: ($) => {
      const personId = $.model.confirmingRemoval;

      return personId === null || $.model.removing
        ? $.model
        : $.evolve({ removeError: null, removing: true }).run(
            RemovePerson.make({ params: { personId }, query: {} }).pipe(
              Command.match({
                onFailure: (error) =>
                  PeopleSettingsMessage.FailedRemove({
                    reason: describeFailure(error),
                  }),
                onSuccess: () => PeopleSettingsMessage.SucceededRemove(),
              })
            )
          );
    },
    FailedPeople: ($, { reason }) => $.evolve({ peopleError: reason }),
    FailedRemove: ($, { reason }) =>
      $.evolve({ removeError: reason, removing: false }),
    OpenedRemoveDialog: ($, { personId }) =>
      $.model.removing
        ? $.model
        : $.evolve({ confirmingRemoval: personId, removeError: null }),
    PickedInviteRole: ($, { value }) =>
      $.evolve({ inviteRole: value === "admin" ? "admin" : "member" }),
    SubmittedInviteForm: ($) => {
      const email = $.model.inviteEmail.trim();
      const role = $.model.inviteRole;

      return $.evolve({ invitePath: null, peopleError: null }).run(
        InvitePerson.make({
          payload: email === "" ? { role } : { email, role },
        }).pipe(
          Command.match({
            onFailure: (error) =>
              PeopleSettingsMessage.FailedPeople({
                reason: describeFailure(error),
              }),
            onSuccess: ({ path }) =>
              PeopleSettingsMessage.SucceededInvite({ path }),
          })
        )
      );
    },
    SucceededInvite: ($, { path }) => $.evolve({ invitePath: path }),
    SucceededRemove: ($) =>
      $.evolve({ confirmingRemoval: null, removing: false }),
    SucceededReset: ($, { path }) => $.evolve({ resetPath: path }),
  },
  view: (h, model) => {
    const viewer: Session = h.props.viewer;

    const removeDialog = (person: {
      readonly id: typeof PersonIdSchema.Type;
      readonly name: string;
    }) =>
      AlertDialog(h, {
        key: `remove-${person.id}`,
        onEmit: (event) => {
          if (Predicate.isTagged(event, "RequestedOpen")) {
            return PeopleSettingsMessage.OpenedRemoveDialog({
              personId: person.id,
            });
          }

          return Predicate.isTagged(event, "RequestedClose")
            ? PeopleSettingsMessage.ClosedRemoveDialog()
            : undefined;
        },
        props: { open: model.confirmingRemoval === person.id },
        view: (dialog) =>
          h.div.class("dialog-anchor").children(
            dialog
              .trigger(
                h.button.class("button small danger").attrs({
                  "aria-label": `${t.settings.remove} ${person.name}`,
                  type: "button",
                })
              )
              .children(t.settings.remove),
            dialog.portal(h.div)?.children(
              dialog.backdrop(h.div.class("dialog-backdrop")),
              dialog.viewport(h.div.class("dialog-viewport")).children(
                dialog.popup(h.div.class("dialog")).children(
                  dialog
                    .title(h.h2.class("dialog-title"))
                    .children(t.settings.removeTitle(person.name)),
                  dialog
                    .description(h.p.class("dialog-text"))
                    .children(t.settings.removeConsequences),
                  model.removeError === null
                    ? null
                    : h.p
                        .class("form-error settings-dialog-error")
                        .attr("role", "alert")
                        .children(model.removeError),
                  h.div.class("dialog-actions").children(
                    dialog
                      .initialFocus(
                        dialog.close(
                          h.button
                            .class("button")
                            .attr("type", "button")
                            .disabled(model.removing)
                        )
                      )
                      .children(t.common.cancel),
                    h.button
                      .class("button danger")
                      .attr("type", "button")
                      .disabled(model.removing)
                      .on("click", PeopleSettingsMessage.ConfirmedRemove())
                      .children(
                        model.removing ? t.settings.removing : t.settings.remove
                      )
                  )
                )
              )
            )
          ),
      });

    const people = AsyncResult.isSuccess(h.queries.people)
      ? h.queries.people.value.people
      : [];

    const peopleSection = settingsSection(
      h,
      "settings-people",
      t.settings.people
    ).children(
      h.p.class("settings-note").children(t.settings.peopleNote),
      h.form
        .class("settings-inline")
        .on("submit", PeopleSettingsMessage.SubmittedInviteForm())
        .children(
          h.div.class("field").children(
            h.label
              .class("field-label")
              .attr("for", "settings-invite-email")
              .children(t.settings.email),
            h.input
              .class("field-input")
              .attrs({
                "aria-describedby": "settings-invite-hint",
                autocomplete: "off",
                id: "settings-invite-email",
                type: "email",
              })
              .value(model.inviteEmail)
              .on("input", ({ value }) =>
                PeopleSettingsMessage.ChangedInviteEmail({ value })
              ),
            h.span
              .class("settings-meta")
              .attr("id", "settings-invite-hint")
              .children(t.settings.inviteEmailHint)
          ),
          h.label.class("field").children(
            h.span.class("field-label").children(t.settings.role),
            h.select
              .class("settings-select")
              .value(model.inviteRole)
              .on("change", ({ value }) =>
                PeopleSettingsMessage.PickedInviteRole({ value })
              )
              .children(
                h.option.attr("value", "member").children(t.settings.member),
                h.option.attr("value", "admin").children(t.settings.admin)
              )
          ),
          h.button
            .class("button primary")
            .attr("type", "submit")
            .disabled(h.isRunning(InvitePerson))
            .children(t.settings.createInvitation)
        ),
      errorSlot(h, model.peopleError ?? queryError(h.queries.people)),
      model.invitePath === null
        ? null
        : secretBox(h, t.settings.inviteLink, linkOf(model.invitePath)),
      model.resetPath === null
        ? null
        : secretBox(h, t.settings.resetLink, linkOf(model.resetPath)),
      h.ul.class("settings-list").children(
        people.map((person) =>
          h.li
            .key(person.id)
            .class("settings-row")
            .children(
              h.span
                .class("settings-grow")
                .children(
                  person.name,
                  h.span
                    .class("settings-meta")
                    .children(`${person.email} · ${t.roles[person.role]}`)
                ),
              h.button
                .class("button small")
                .attrs({
                  "aria-label": `${t.settings.resetPassword} ${person.name}`,
                  type: "button",
                })
                .disabled(h.isRunning(IssuePasswordReset))
                .on(
                  "click",
                  PeopleSettingsMessage.ClickedResetPassword({
                    personId: person.id,
                  })
                )
                .children(t.settings.resetPassword),
              person.id === viewer.id ? null : removeDialog(person)
            )
        )
      )
    );

    return peopleSection;
  },
});

export const PeopleSettings = PeopleSettingsNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ListPeople.layer,
      InvitePerson.layer,
      IssuePasswordReset.layer,
      RemovePerson.layer
    ).pipe(Layer.provide(FonotekaAdmin.layer))
  )
);
