import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Menu, MenuEvents } from "effect/ui/kit";

import { AppNoDeps } from "../src/app/app.js";
import { AppRoute } from "../src/app/routes.js";
import type { Session } from "../src/client/domain/session.js";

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

const tabs = HtmlLocator.role("navigation", { name: "Settings" });

const openMenu = MenuEvents.RequestedOpen({
  reason: "trigger-press",
  triggerId: null,
});

describe("the app's settings", () => {
  it.effect("opens people first, under the app's own top bar", () =>
    Effect.gen(function* people() {
      const s = yield* HtmlScene.make(AppNoDeps, {
        route: AppRoute.Settings(),
      });

      s.loaded("session", alex)
        .expectNone()
        .expect(HtmlLocator.role("link", { name: "Fonoteka" }))
        .toExist()
        .expect(tabs)
        .toExist()
        .expect(HtmlLocator.role("link", { name: "People" }))
        .toHaveAttribute("aria-current", "page")
        .expect(HtmlLocator.role("link", { name: "Dictionary" }))
        .toHaveAttribute(
          "href",
          AppRoute.SettingsTab.href({ params: { tab: "dictionary" } })
        );
    })
  );

  it.effect("marks the tab in the address as current", () =>
    Effect.gen(function* dictionaryTab() {
      const s = yield* HtmlScene.make(AppNoDeps, {
        route: AppRoute.SettingsTab({ params: { tab: "tags" } }),
      });

      s.loaded("session", alex)
        .expectNone()
        .expect(HtmlLocator.role("link", { name: "Tags" }))
        .toHaveAttribute("aria-current", "page")
        .expect(HtmlLocator.role("link", { name: "People" }))
        .toHaveAttribute("aria-current", false);
    })
  );

  it.effect(
    "offers an admin Account, Import recordings, Settings and Sign out",
    () =>
      Effect.gen(function* adminMenu() {
        const s = yield* HtmlScene.make(AppNoDeps, {
          route: AppRoute.Account(),
        });

        s.loaded("session", alex)
          .expectNone()
          .childEmit(Menu, "account", openMenu)
          .expect(HtmlLocator.role("menuitem"))
          .toHaveCount(4)
          .expect(HtmlLocator.role("menuitem", { name: "Account" }))
          .toHaveAttribute("href", AppRoute.Account.href())
          .expect(HtmlLocator.role("menuitem", { name: "Import recordings" }))
          .toHaveAttribute("href", AppRoute.Import.href())
          .expect(HtmlLocator.role("menuitem", { name: "Settings" }))
          .toHaveAttribute("href", AppRoute.Settings.href());
      })
  );

  it.effect("offers a member everything but Settings", () =>
    Effect.gen(function* memberMenu() {
      const s = yield* HtmlScene.make(AppNoDeps, {
        route: AppRoute.Account(),
      });

      s.loaded("session", sam)
        .expectNone()
        .childEmit(Menu, "account", openMenu)
        .expect(HtmlLocator.role("menuitem"))
        .toHaveCount(3)
        .expect(HtmlLocator.role("menuitem", { name: "Settings" }))
        .toBeAbsent();
    })
  );
});
