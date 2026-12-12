import { describe, expect, it } from "@effect/vitest";
import {
  DeviceSchema,
  VaultUnavailable,
  WorkspaceIdSchema,
} from "@fonoteka/core";
import { Effect, Schema } from "effect";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";

import {
  AccountPageNoDeps,
  ChooseLanguage,
} from "../src/app/pages/account-page.js";
import { SignOut } from "../src/client/auth/commands/sign-out.js";
import { AuthUnavailable } from "../src/client/domain/auth-unavailable.js";
import type { Session } from "../src/client/domain/session.js";
import { IssueDeviceToken } from "../src/client/fonoteka-browser/commands/issue-device-token.js";
import { RevokeDevice } from "../src/client/fonoteka-browser/commands/revoke-device.js";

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

const decodeDevice = Schema.decodeSync(DeviceSchema);

const kitchen = decodeDevice({
  createdAt: JUNE_2020,
  id: "01990000-0000-7000-8000-000000000001",
  name: "Kitchen dictaphone",
  ownerId: "alex",
  revokedAt: null,
});

const oldPhone = decodeDevice({
  createdAt: JUNE_2020,
  id: "01990000-0000-7000-8000-000000000002",
  name: "Old phone",
  ownerId: "alex",
  revokedAt: JUNE_2020 + 1000,
});

const devices = [kitchen, oldPhone];

const vaultDown = new VaultUnavailable({
  operation: "test",
  reason: "disk is gone",
  workspace: WorkspaceIdSchema.make("home"),
});

const region = (name: string) => HtmlLocator.role("region", { name });

const alertIn = (name: string) =>
  Locator.inside(region(name), HtmlLocator.role("alert"));

const open = (viewer: Session) =>
  Effect.gen(function* openPage() {
    const s = yield* HtmlScene.make(AccountPageNoDeps, { viewer });

    return s.loaded("devices", { devices });
  });

describe("the account page", () => {
  it.effect("shows who is signed in with their role, and signs them out", () =>
    Effect.gen(function* account() {
      const s = yield* open(alex);
      const signOut = HtmlLocator.role("button", { name: "Sign out" });

      s.expect(HtmlLocator.role("heading", { name: "Account" }))
        .toExist()
        .expect(Locator.text("Alex · alex@example.com"))
        .toExist()
        .expect(Locator.className("settings-badge"))
        .toHaveText("admin")
        .click(signOut)
        .expectExact(SignOut)
        .expect(signOut)
        .toBeDisabled()
        .fail(SignOut, new AuthUnavailable({ reason: "offline" }))
        .expect(alertIn("Account"))
        .toHaveText(/out of reach/u)
        .expect(signOut)
        .toBeDisabled(false);
    })
  );

  it.effect("saves the picked language for this browser and reloads", () =>
    Effect.gen(function* language() {
      const s = yield* open(sam);
      const select = HtmlLocator.role("combobox", { name: "Language" });

      s.expect(Locator.inside(select, HtmlLocator.role("option")))
        .toHaveCount(3)
        .expect(select)
        .toHaveValue("")
        .change(select, "pl")
        .expectExact(ChooseLanguage.make({ locale: "pl" }))
        // oxlint-disable-next-line unicorn/no-useless-undefined -- ChooseLanguage succeeds with void, which a Scene settles as undefined.
        .resolve(ChooseLanguage, undefined)
        .change(select, "")
        .expectExact(ChooseLanguage.make({ locale: null }))
        // oxlint-disable-next-line unicorn/no-useless-undefined -- ChooseLanguage succeeds with void, which a Scene settles as undefined.
        .resolve(ChooseLanguage, undefined);
    })
  );

  it.effect("adds a device by its trimmed name and shows its token once", () =>
    Effect.gen(function* addDevice() {
      const s = yield* open(sam);
      const name = HtmlLocator.role("textbox", { name: "New device name" });
      const add = HtmlLocator.role("button", { name: "Add device" });

      s.type(name, "   ").submit(name).expectNone();

      s.type(name, "  Car recorder ")
        .submit(name)
        .expectExact(IssueDeviceToken);

      expect(s.pending[0]?.command.args).toEqual({
        payload: { name: "Car recorder" },
      });

      s.expect(add)
        .toBeDisabled()
        .resolve(IssueDeviceToken, {
          deviceId: kitchen.id,
          token: "secret-device-token",
          workspace: "home",
        })
        .expect(Locator.className("settings-code"))
        .toHaveText("secret-device-token")
        .expect(Locator.text("Copy it now"))
        .toExist()
        .expect(name)
        .toHaveValue("")
        .expect(add)
        .toBeDisabled(false);
    })
  );

  it.effect(
    "lists active devices with the day they were added, and revokes one",
    () =>
      Effect.gen(function* listDevices() {
        const s = yield* open(alex);

        const revoke = HtmlLocator.role("button", {
          name: "Revoke Kitchen dictaphone",
        });

        s.expect(Locator.inside(region("Devices"), Locator.tag("li")))
          .toHaveCount(1)
          .expect(Locator.text("Kitchen dictaphone"))
          .toExist()
          .expect(
            Locator.inside(
              region("Devices"),
              Locator.className("settings-meta")
            )
          )
          .toHaveText(/Added .*2020/u)
          .expect(Locator.text("Old phone"))
          .toBeAbsent()
          .click(revoke)
          .expectExact(RevokeDevice);

        expect(s.pending[0]?.command.args).toEqual({
          params: { deviceId: kitchen.id },
          query: {},
        });

        s.expect(revoke)
          .toBeDisabled()
          .fail(RevokeDevice, vaultDown)
          .expect(alertIn("Devices"))
          .toHaveText(/notes aren't answering/u);
      })
  );

  it.effect("says why the devices didn't load", () =>
    Effect.gen(function* devicesFailed() {
      const s = yield* HtmlScene.make(AccountPageNoDeps, { viewer: sam });

      s.loadFailed("devices", vaultDown)
        .expect(alertIn("Devices"))
        .toHaveText(/notes aren't answering/u);
    })
  );

  it.effect("tells an admin they see everyone's devices", () =>
    Effect.gen(function* adminView() {
      const s = yield* open(alex);

      s.expect(Locator.text("You see everyone’s devices")).toExist();
    })
  );

  it.effect("shows a member only their own devices", () =>
    Effect.gen(function* memberView() {
      const s = yield* open(sam);

      s.expect(Locator.text("A device token lets"))
        .toExist()
        .expect(Locator.text("You see everyone’s devices"))
        .toBeAbsent();
    })
  );
});
