import { revokeDeviceContract } from "@fonoteka/core/contracts";
import { Effect, Layer, Redacted, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { SignOut } from "../../client/auth/commands/sign-out.js";
import { Auth } from "../../client/auth/services/auth.js";
import { SessionSchema } from "../../client/domain/session.js";
import type { Session } from "../../client/domain/session.js";
import { IssueDeviceToken } from "../../client/fonoteka-browser/commands/issue-device-token.js";
import { RevokeDevice } from "../../client/fonoteka-browser/commands/revoke-device.js";
import { ListDevices } from "../../client/fonoteka-browser/queries/list-devices.js";
import { FonotekaBrowser } from "../../client/fonoteka-browser/services/fonoteka-browser.js";
import {
  chooseLocale,
  chosenLocale,
  isLocale,
  LOCALE_NAMES,
  LOCALES,
  LocaleSchema,
} from "../../client/i18n/locale.js";
import { describeFailure, t } from "../../client/i18n/messages.js";
import { currentTime, dayLabel } from "../lib/time.js";
import {
  errorSlot,
  queryError,
  secretBox,
  settingsSection,
} from "../settings/settings-parts.js";

const DeviceIdSchema = revokeDeviceContract.input.fields.deviceId;

const Secret = Schema.Redacted(Schema.String);

export const ChooseLanguage = Command.make(
  "ChooseLanguage",
  { args: { locale: Schema.NullOr(LocaleSchema) } },
  ({ locale }) =>
    Effect.sync(() => {
      chooseLocale(locale);
      window.location.reload();
    })
);

export const AccountPageMessage = UiSchema.TaggedEnum({
  ChangedDeviceName: { value: Schema.String },
  ClickedRevoke: { deviceId: DeviceIdSchema },
  ClickedSignOut: {},
  FailedDevices: { reason: Schema.String },
  FailedSignOut: { reason: Schema.String },
  PickedLanguage: { value: Schema.String },
  SubmittedDeviceForm: {},
  SucceededIssueDevice: { token: Secret },
});

export const AccountPageNoDeps = Html.component({
  message: AccountPageMessage,
  model: Schema.Struct({
    deviceError: Schema.NullOr(Schema.String),
    deviceName: Schema.String,
    deviceToken: Schema.NullOr(Secret),
    signOutError: Schema.NullOr(Schema.String),
  }),
  name: "AccountPage",
  props: Schema.Struct({ viewer: SessionSchema }),
  queries: {
    devices: { args: () => ({ query: {} }), query: ListDevices },
  },
}).make({
  head: () => [Head.title(t.app.accountSettings)],
  init: () => ({
    deviceError: null,
    deviceName: "",
    deviceToken: null,
    signOutError: null,
  }),
  update: {
    ChangedDeviceName: ($, { value }) => $.evolve({ deviceName: value }),
    ClickedRevoke: ($, { deviceId }) =>
      $.evolve({ deviceError: null }).run(
        RevokeDevice.make({ params: { deviceId }, query: {} }).pipe(
          Command.match({
            onFailure: (error) =>
              AccountPageMessage.FailedDevices({
                reason: describeFailure(error),
              }),
            onSuccess: () => Component.noop,
          })
        )
      ),
    ClickedSignOut: ($) =>
      $.evolve({ signOutError: null }).run(
        SignOut.make().pipe(
          Command.match({
            onFailure: (error) =>
              AccountPageMessage.FailedSignOut({
                reason: describeFailure(error),
              }),
            onSuccess: () => Component.noop,
          })
        )
      ),
    FailedDevices: ($, { reason }) => $.evolve({ deviceError: reason }),
    FailedSignOut: ($, { reason }) => $.evolve({ signOutError: reason }),
    PickedLanguage: ($, { value }) =>
      $.run(
        ChooseLanguage.make({ locale: isLocale(value) ? value : null }).pipe(
          Command.asNoop
        )
      ),
    SubmittedDeviceForm: ($) => {
      const name = $.model.deviceName.trim();

      return name === ""
        ? $.model
        : $.evolve({ deviceError: null, deviceToken: null }).run(
            IssueDeviceToken.make({ payload: { name } }).pipe(
              Command.match({
                onFailure: (error) =>
                  AccountPageMessage.FailedDevices({
                    reason: describeFailure(error),
                  }),
                onSuccess: ({ token }) =>
                  AccountPageMessage.SucceededIssueDevice({
                    token: Redacted.make(token),
                  }),
              })
            )
          );
    },
    SucceededIssueDevice: ($, { token }) =>
      $.evolve({ deviceName: "", deviceToken: () => token }),
  },
  view: (h, model) => {
    const viewer: Session = h.props.viewer;

    const account = h.section
      .class("settings-section")
      .attr("aria-labelledby", "account-title")
      .children(
        h.h1
          .class("settings-title")
          .attr("id", "account-title")
          .children(t.app.accountSettings),
        h.p.children(
          `${viewer.name} · ${viewer.email}`,
          h.span.class("settings-badge").children(t.roles[viewer.role])
        ),
        h.button
          .class("button settings-action")
          .attr("type", "button")
          .disabled(h.isRunning(SignOut))
          .on("click", AccountPageMessage.ClickedSignOut())
          .children(t.settings.signOut),
        errorSlot(h, model.signOutError)
      );

    const language = settingsSection(
      h,
      "account-language",
      t.settings.language
    ).children(
      h.select
        .class("settings-select")
        .attr("aria-label", t.settings.language)
        .value(chosenLocale() ?? "")
        .on("change", ({ value }) =>
          AccountPageMessage.PickedLanguage({ value })
        )
        .children(
          h.option.attr("value", "").children(t.settings.languageAutomatic),
          LOCALES.map((option) =>
            h.option
              .key(option)
              .attrs({ lang: option, value: option })
              .children(LOCALE_NAMES[option])
          )
        ),
      h.p.class("settings-note").children(t.settings.languageNote)
    );

    const devices = AsyncResult.isSuccess(h.queries.devices)
      ? h.queries.devices.value.devices.filter(
          (device) => device.revokedAt === null
        )
      : [];

    const now = currentTime();

    const devicesSection = settingsSection(
      h,
      "account-devices",
      t.settings.devices
    ).children(
      h.p
        .class("settings-note")
        .children(
          viewer.role === "admin"
            ? `${t.settings.devicesNote}${t.settings.devicesAdminNote}`
            : t.settings.devicesNote
        ),
      h.form
        .class("settings-inline")
        .on("submit", AccountPageMessage.SubmittedDeviceForm())
        .children(
          h.label.class("field").children(
            h.span.class("field-label").children(t.settings.newDeviceName),
            h.input
              .class("field-input")
              .attrs({
                maxlength: "64",
                placeholder: t.settings.deviceNamePlaceholder,
                required: "",
              })
              .value(model.deviceName)
              .on("input", ({ value }) =>
                AccountPageMessage.ChangedDeviceName({ value })
              )
          ),
          h.button
            .class("button primary")
            .attr("type", "submit")
            .disabled(h.isRunning(IssueDeviceToken))
            .children(t.settings.addDevice)
        ),
      errorSlot(h, model.deviceError ?? queryError(h.queries.devices)),
      model.deviceToken === null
        ? null
        : secretBox(
            h,
            t.settings.deviceToken,
            Redacted.value(model.deviceToken)
          ),
      h.ul.class("settings-list").children(
        devices.map((device) =>
          h.li
            .key(device.id)
            .class("settings-row")
            .children(
              h.span
                .class("settings-grow")
                .children(
                  device.name,
                  h.span
                    .class("settings-meta")
                    .children(t.settings.added(dayLabel(device.createdAt, now)))
                ),
              h.button
                .class("button small")
                .attrs({
                  "aria-label": `${t.settings.revoke} ${device.name}`,
                  type: "button",
                })
                .disabled(h.isRunning(RevokeDevice))
                .on(
                  "click",
                  AccountPageMessage.ClickedRevoke({ deviceId: device.id })
                )
                .children(t.settings.revoke)
            )
        )
      )
    );

    return h.main
      .class("settings")
      .children(
        h.div.class("settings-page").children(account, language, devicesSection)
      );
  },
});

export const AccountPage = AccountPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      SignOut.layer.pipe(Layer.provide(Auth.layer)),
      Layer.mergeAll(
        ListDevices.layer,
        IssueDeviceToken.layer,
        RevokeDevice.layer
      ).pipe(Layer.provide(FonotekaBrowser.layer))
    )
  )
);
