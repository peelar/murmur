import { describe, expect, it } from "@effect/vitest";
import {
  PersonNotFound,
  PersonSchema,
  VaultUnavailable,
  WorkspaceIdSchema,
} from "@fonoteka/core";
import { Effect, Schema } from "effect";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Dialog, DialogEvents } from "effect/ui/kit";
import { Locator } from "effect/ui/testing";

import { PeopleSettingsNoDeps } from "../src/app/settings/people-settings.js";
import type { Session } from "../src/client/domain/session.js";
import { InvitePerson } from "../src/client/fonoteka-admin/commands/invite-person.js";
import { IssuePasswordReset } from "../src/client/fonoteka-admin/commands/issue-password-reset.js";
import { RemovePerson } from "../src/client/fonoteka-admin/commands/remove-person.js";

const alex: Session = {
  email: "alex@example.com",
  id: "alex",
  name: "Alex",
  role: "admin",
};

const sam: Session = {
  email: "sam@example.com",
  id: "sam",
  name: "Sam",
  role: "member",
};

const JUNE_2020 = Date.UTC(2020, 5, 15, 12);

const decodePerson = Schema.decodeSync(PersonSchema);

const samPerson = decodePerson({ ...sam, createdAt: JUNE_2020 });

const people = [decodePerson({ ...alex, createdAt: JUNE_2020 }), samPerson];

const token = "a".repeat(64);

const vaultDown = new VaultUnavailable({
  operation: "test",
  reason: "disk is gone",
  workspace: WorkspaceIdSchema.make("home"),
});

const region = (name: string) => HtmlLocator.role("region", { name });

const alertIn = (name: string) =>
  Locator.inside(region(name), HtmlLocator.role("alert"));

const removeDialog = HtmlLocator.role("alertdialog", { name: "Remove Sam?" });

const inDialog = (name: string) =>
  Locator.inside(removeDialog, HtmlLocator.role("button", { name }));

const open = (viewer: Session) =>
  Effect.gen(function* openPage() {
    const s = yield* HtmlScene.make(PeopleSettingsNoDeps, { viewer });

    return s.loaded("people", { people });
  });

describe("the people settings", () => {
  it.effect(
    "invites someone, with or without an address, and shows the link",
    () =>
      Effect.gen(function* invite() {
        const s = yield* open(alex);
        const email = HtmlLocator.role("textbox", { name: "Email" });
        const role = HtmlLocator.role("combobox", { name: "Role" });

        const create = HtmlLocator.role("button", {
          name: "Create invitation",
        });

        s.change(role, "admin").click(create).expectExact(InvitePerson);

        expect(s.pending[0]?.command.args).toEqual({
          payload: { role: "admin" },
        });

        s.expect(create)
          .toBeDisabled()
          .resolve(InvitePerson, {
            expiresAt: JUNE_2020,
            path: `/#/invite/${token}`,
            token,
          })
          .expect(Locator.text("It works once, for seven days"))
          .toExist()
          .expect(Locator.className("settings-code"))
          .toHaveText(`${window.location.origin}/#/invite/${token}`)
          .type(email, " kid@example.com ")
          .click(create)
          .expectExact(InvitePerson);

        expect(s.pending[0]?.command.args).toEqual({
          payload: { email: "kid@example.com", role: "admin" },
        });

        s.fail(InvitePerson, vaultDown)
          .expect(alertIn("People"))
          .toHaveText(/notes aren't answering/u)
          .expect(Locator.className("settings-code"))
          .toBeAbsent();
      })
  );

  it.effect("resets a password and shows the reset link", () =>
    Effect.gen(function* reset() {
      const s = yield* open(alex);

      const resetSam = HtmlLocator.role("button", {
        name: "Reset password Sam",
      });

      s.click(resetSam).expectExact(IssuePasswordReset);

      expect(s.pending[0]?.command.args).toEqual({
        params: { personId: "sam" },
        payload: {},
      });

      s.expect(resetSam)
        .toBeDisabled()
        .resolve(IssuePasswordReset, {
          expiresAt: JUNE_2020,
          path: `/#/reset/${token}`,
          token,
        })
        .expect(Locator.text("for 24 hours"))
        .toExist()
        .expect(Locator.className("settings-code"))
        .toHaveText(`${window.location.origin}/#/reset/${token}`)
        .click(resetSam)
        .fail(
          IssuePasswordReset,
          new PersonNotFound({ personId: samPerson.id })
        )
        .expect(alertIn("People"))
        .toHaveText(/out of reach/u);
    })
  );

  it.effect("offers to remove everyone but yourself", () =>
    Effect.gen(function* notYourself() {
      const s = yield* open(alex);

      s.expect(HtmlLocator.role("button", { name: "Remove Sam" }))
        .toExist()
        .expect(HtmlLocator.role("button", { name: "Remove Alex" }))
        .toBeAbsent()
        .expect(HtmlLocator.role("button", { name: "Reset password Alex" }))
        .toExist();
    })
  );

  it.effect(
    "removes a person only after confirming, and holds the dialog open while removing",
    () =>
      Effect.gen(function* remove() {
        const s = yield* open(alex);

        s.expect(removeDialog)
          .toBeAbsent()
          .childEmit(
            Dialog,
            "remove-sam",
            DialogEvents.RequestedOpen({ triggerId: null })
          )
          .expect(removeDialog)
          .toExist()
          .expect(Locator.text("signed out everywhere"))
          .toExist()
          .expectNone()
          .click(inDialog("Remove"))
          .expectExact(RemovePerson);

        expect(s.pending[0]?.command.args).toEqual({
          params: { personId: "sam" },
          query: {},
        });

        s.expect(inDialog("Removing"))
          .toBeDisabled()
          .expect(inDialog("Cancel"))
          .toBeDisabled()
          .keepPending(RemovePerson)
          .childEmit(
            Dialog,
            "remove-sam",
            DialogEvents.RequestedClose({ reason: "escape-key" })
          )
          .expect(removeDialog)
          .toExist()
          .fail(RemovePerson, vaultDown)
          .expect(Locator.inside(removeDialog, HtmlLocator.role("alert")))
          .toHaveText(/notes aren't answering/u)
          .expect(inDialog("Remove"))
          .toBeDisabled(false)
          .click(inDialog("Remove"))
          .expect(Locator.inside(removeDialog, HtmlLocator.role("alert")))
          .toBeAbsent()
          .resolve(RemovePerson, { removed: true })
          .expect(removeDialog)
          .toBeAbsent();
      })
  );
});
