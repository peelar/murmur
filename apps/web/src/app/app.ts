import { Layer, Predicate, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";
import { Menu } from "effect/ui/kit";

import { SignOut } from "../client/auth/commands/sign-out.js";
import { GetSession } from "../client/auth/queries/get-session.js";
import { Auth } from "../client/auth/services/auth.js";
import type { Session } from "../client/domain/session.js";
import { locale } from "../client/i18n/locale.js";
import { t } from "../client/i18n/messages.js";
import { icon } from "./components/icon.js";
import { LEGACY_PAGE, legacyHref, OpenLegacy } from "./legacy.js";
import { DictionaryPage } from "./pages/dictionary-page.js";
import { ResetPasswordPage } from "./pages/reset-password-page.js";
import { SignInPage } from "./pages/sign-in.js";
import { TimelinePage } from "./pages/timeline-page.js";
import { WelcomePage } from "./pages/welcome-page.js";
import type { TimelineRoute } from "./routes.js";
import { AppRoute } from "./routes.js";
import { TagsSettings } from "./settings/tags-settings.js";

const legacyPath = (route: typeof AppRoute.Type) =>
  AppRoute.match(route, {
    Dictionary: () => null,
    Home: () => null,
    Invite: () => null,
    NotFound: () => null,
    Note: () => null,
    Record: () => "/record",
    Reset: () => null,
    Settings: () => "/settings",
    Tags: () => null,
  });

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  ChangedSearch: { text: Schema.String },
  ClosedMenu: {},
  FailedSignOut: {},
  OpenedMenu: {},
  PickedMenuItem: { value: Schema.String },
  ToggledSearch: {},
});

const menuItems = (viewer: Session) => [
  { href: legacyHref("/settings"), label: t.app.settings, value: "settings" },
  ...(viewer.role === "admin"
    ? [
        { href: AppRoute.Tags.href(), label: t.app.tags, value: "tags" },
        {
          href: AppRoute.Dictionary.href(),
          label: t.app.dictionary,
          value: "dictionary",
        },
      ]
    : []),
  { href: null, label: t.app.signOut, value: "sign-out" },
];

const isTimeline = (
  route: typeof AppRoute.Type
): route is typeof TimelineRoute.Type =>
  Predicate.isTagged(route, "Home") || Predicate.isTagged(route, "Note");

const topBar = <M>(
  h: Html.H<M | typeof AppMessage.Type>,
  query: string | null,
  viewer: Session,
  model: { readonly menuOpen: boolean; readonly searchOpen: boolean }
) => {
  const items = menuItems(viewer);

  return h.header
    .class("topbar")
    .attr("data-search-open", model.searchOpen ? "" : undefined)
    .children(
      h.a
        .class("wordmark")
        .attr("href", AppRoute.Home.href())
        .children("murmur"),
      query === null
        ? h.span.class("spacer")
        : h.search.class("search").children(
            icon(h, "search", 20),
            h.input
              .class("search-input")
              .attrs({
                "aria-label": t.app.searchNotes,
                autocomplete: "off",
                enterkeyhint: "search",
                placeholder: t.app.searchNotes,
                type: "search",
              })
              .value(query)
              .on("input", ({ value }) =>
                AppMessage.ChangedSearch({ text: value })
              )
          ),
      query === null
        ? null
        : h.button
            .class("icon-button search-toggle")
            .attrs({
              "aria-expanded": model.searchOpen ? "true" : "false",
              "aria-label": t.app.search,
              type: "button",
            })
            .on("click", AppMessage.ToggledSearch())
            .children(icon(h, "search", 22)),
      h.a
        .class("record")
        .attrs({
          "aria-label": t.app.recordNote,
          href: legacyHref("/record"),
          rel: "external",
        })
        .children(
          h.i.class("record-dot"),
          h.span.class("record-label").children(t.app.record),
          icon(h, "mic", 22)
        ),
      Menu(h, {
        key: "account",
        onEmit: (event) => {
          if (Predicate.isTagged(event, "Picked")) {
            return AppMessage.PickedMenuItem({ value: event.value });
          }

          if (Predicate.isTagged(event, "RequestedOpen")) {
            return AppMessage.OpenedMenu();
          }

          return Predicate.isTagged(event, "RequestedClose")
            ? AppMessage.ClosedMenu()
            : undefined;
        },
        props: { align: "end", items, open: model.menuOpen },
        view: (menu) =>
          h.div.class("account").children(
            menu
              .trigger({
                element: h.button.class("avatar").attrs({
                  "aria-label": t.app.account(viewer.name),
                  type: "button",
                }),
              })
              .children(viewer.name.slice(0, 1).toUpperCase()),
            menu.positioner(h.div.class("menu-positioner")).children(
              menu.popup(h.div.class("menu")).children(
                items.map((item) =>
                  item.href === null
                    ? menu
                        .item({
                          element: h.div.class("menu-item"),
                          value: item.value,
                        })
                        .children(item.label)
                    : menu
                        .linkItem({
                          element: h.a.class("menu-item").attrs({
                            href: item.href,
                            rel: item.href.startsWith(LEGACY_PAGE)
                              ? "external"
                              : undefined,
                          }),
                          value: item.value,
                        })
                        .children(item.label)
                )
              )
            )
          ),
      })
    );
};

export const AppNoDeps = Html.component({
  message: AppMessage,
  model: Schema.Struct({
    menuOpen: Schema.Boolean,
    route: AppRoute,
    searchOpen: Schema.Boolean,
  }),
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  queries: {
    session: {
      args: ({ model }) => (legacyPath(model.route) === null ? {} : undefined),
      query: GetSession,
    },
  },
}).make({
  head: () => [
    Head.titleTemplate((title) => `${title} · murmur`),
    HtmlHead.lang(locale),
  ],
  init: ($) => {
    const path = legacyPath($.props.route);

    const model = {
      menuOpen: false,
      route: $.props.route,
      searchOpen: false,
    };

    return path === null
      ? $.set(model)
      : $.set(model).run(OpenLegacy.make({ path }).pipe(Command.asNoop));
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessage.ChangedRoute({ route })
    ),
  ],
  update: {
    ChangedRoute: ($, { route }) => {
      const path = legacyPath(route);

      return path === null
        ? $.evolve({ route: () => route })
        : $.evolve({ route: () => route }).run(
            OpenLegacy.make({ path }).pipe(Command.asNoop)
          );
    },
    ChangedSearch: ($, { text }) =>
      isTimeline($.model.route)
        ? $.run(
            Router.patchSearch(AppRoute, $.model.route, {
              q: text === "" ? undefined : text,
            }).pipe(Command.asNoop)
          )
        : $.model,
    ClosedMenu: ($) => $.evolve({ menuOpen: false }),
    FailedSignOut: ($) => $.model,
    OpenedMenu: ($) => $.evolve({ menuOpen: true }),
    PickedMenuItem: ($, { value }) =>
      value === "sign-out"
        ? $.evolve({ menuOpen: false }).run(
            SignOut.make().pipe(
              Command.match({
                onFailure: () => AppMessage.FailedSignOut(),
                onSuccess: () => AppMessage.FailedSignOut(),
              })
            )
          )
        : $.evolve({ menuOpen: false }),
    ToggledSearch: ($) => $.evolve({ searchOpen: (open) => !open }),
  },
  view: (h, model) => {
    if (legacyPath(model.route) !== null) {
      return h.div.class("app");
    }

    if (Predicate.isTagged(model.route, "NotFound")) {
      return h.main
        .class("auth")
        .children(
          h.div
            .class("auth-card")
            .children(
              h.h1.class("wordmark").children("murmur"),
              h.p(t.app.notFound),
              h.a.attr("href", AppRoute.Home.href()).children(t.app.goToNotes)
            )
        );
    }

    if (Predicate.isTagged(model.route, "Invite")) {
      return WelcomePage(h, {
        key: "welcome",
        props: { token: model.route.params.token },
      });
    }

    if (Predicate.isTagged(model.route, "Reset")) {
      return ResetPasswordPage(h, {
        key: "reset-password",
        props: { token: model.route.params.token },
      });
    }

    return AsyncResult.match(h.queries.session, {
      onFailure: () =>
        h.main
          .class("auth")
          .children(
            h.div
              .class("auth-card")
              .children(
                h.h1.class("wordmark").children("murmur"),
                h.p.attr("role", "alert").children(t.app.serverDown)
              )
          ),
      onInitial: () => h.div.class("app"),
      onSuccess: ({ value }) => {
        if (value === null) {
          return SignInPage(h, {});
        }

        const { route } = model;

        if (Predicate.isTagged(route, "Dictionary")) {
          return h.div
            .class("app")
            .children(
              topBar(h, null, value, model),
              DictionaryPage(h, { key: "dictionary" })
            );
        }

        if (Predicate.isTagged(route, "Tags")) {
          return h.div
            .class("app")
            .children(
              topBar(h, null, value, model),
              h.main.class("tags").children(TagsSettings(h, { key: "tags" }))
            );
        }

        return isTimeline(route)
          ? h.div.class("app").children(
              topBar(h, route.search.q ?? "", value, model),
              TimelinePage(h, {
                key: "timeline",
                props: { route, viewer: value },
              })
            )
          : SignInPage(h, {});
      },
    });
  },
});

export const App = AppNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(GetSession.layer, SignOut.layer).pipe(
      Layer.provide(Auth.layer)
    )
  )
);
