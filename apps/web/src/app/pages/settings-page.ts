import { Match } from "effect";
import type { Html } from "effect/ui/html";

import type { Session } from "../../client/domain/session.js";
import { t } from "../../client/i18n/messages.js";
import { AppRoute } from "../routes.js";
import type { SettingsTab } from "../routes.js";
import { DictionarySettings } from "../settings/dictionary-settings.js";
import { PeopleSettings } from "../settings/people-settings.js";
import { TagsSettings } from "../settings/tags-settings.js";

const TABS: readonly { readonly label: string; readonly tab: SettingsTab }[] = [
  { label: t.settings.people, tab: "people" },
  { label: t.tags.title, tab: "tags" },
  { label: t.dictionary.title, tab: "dictionary" },
];

export const settingsPage = <M>(
  h: Html.H<M>,
  tab: SettingsTab,
  viewer: Session
) =>
  h.main.class("settings").children(
    h.div.class("settings-page").children(
      h.h1.class("settings-title").children(t.app.settings),
      h.nav
        .class("settings-tabs")
        .attr("aria-label", t.app.settings)
        .children(
          TABS.map((item) =>
            h.a
              .class("settings-tab")
              .key(item.tab)
              .attrs({
                "aria-current": item.tab === tab ? "page" : undefined,
                href: AppRoute.SettingsTab.href({ params: { tab: item.tab } }),
              })
              .children(item.label)
          )
        ),
      Match.value(tab).pipe(
        Match.when("people", () =>
          PeopleSettings(h, { key: "people", props: { viewer } })
        ),
        Match.when("tags", () => TagsSettings(h, { key: "tags" })),
        Match.when("dictionary", () =>
          DictionarySettings(h, { key: "dictionary" })
        ),
        Match.exhaustive
      )
    )
  );
