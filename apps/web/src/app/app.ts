import { Layer, Predicate, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";
import { Menu } from "effect/ui/kit";

import { SignOut } from "../client/auth/commands/sign-out.js";
import { GetSession } from "../client/auth/queries/get-session.js";
import { Auth } from "../client/auth/services/auth.js";
import type { Session } from "../client/domain/session.js";
import { icon } from "./components/icon.js";
import { legacyHref, OpenLegacy } from "./legacy.js";
import { SignInPage } from "./pages/sign-in.js";
import { TimelinePage } from "./pages/timeline-page.js";
import type { TimelineRoute } from "./routes.js";
import { AppRoute } from "./routes.js";

const legacyPath = (route: typeof AppRoute.Type) =>
  AppRoute.match(route, {
    Home: () => null,
    Invite: ({ params }) => `/invite/${params.token}`,
    NotFound: () => null,
    Note: () => null,
    Record: () => "/record",
    Reset: ({ params }) => `/reset/${params.token}`,
    Settings: () => "/settings",
    Tags: () => "/tags",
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
  { label: "Settings", value: "settings" },
  ...(viewer.role === "admin" ? [{ label: "Tags", value: "tags" }] : []),
  { label: "Sign out", value: "sign-out" },
];

const isTimeline = (
  route: typeof AppRoute.Type
): route is typeof TimelineRoute.Type =>
  Predicate.isTagged(route, "Home") || Predicate.isTagged(route, "Note");

const topBar = <M>(
  h: Html.H<M | typeof AppMessage.Type>,
  route: typeof TimelineRoute.Type,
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
      h.search.class("search").children(
        icon(h, "search", 20),
        h.input
          .class("search-input")
          .attrs({
            "aria-label": "Search notes",
            autocomplete: "off",
            enterkeyhint: "search",
            placeholder: "Search notes",
            type: "search",
          })
          .value(route.search.q ?? "")
          .on("input", ({ value }) => AppMessage.ChangedSearch({ text: value }))
      ),
      h.button
        .class("icon-button search-toggle")
        .attrs({
          "aria-expanded": model.searchOpen ? "true" : "false",
          "aria-label": "Search",
          type: "button",
        })
        .on("click", AppMessage.ToggledSearch())
        .children(icon(h, "search", 22)),
      h.a
        .class("record")
        .attrs({
          "aria-label": "Record a note",
          href: legacyHref("/record"),
          rel: "external",
        })
        .children(
          h.i.class("record-dot"),
          h.span.class("record-label").children("Record"),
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
                  "aria-label": `${viewer.name}'s account`,
                  type: "button",
                }),
              })
              .children(viewer.name.slice(0, 1).toUpperCase()),
            menu.positioner(h.div.class("menu-positioner")).children(
              menu.popup(h.div.class("menu")).children(
                items.map((item) =>
                  item.value === "sign-out"
                    ? menu
                        .item({
                          element: h.div.class("menu-item"),
                          value: item.value,
                        })
                        .children(item.label)
                    : menu
                        .linkItem({
                          element: h.a.class("menu-item").attrs({
                            href: legacyHref(`/${item.value}`),
                            rel: "external",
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
    HtmlHead.lang("en"),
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
              h.p("This page doesn't exist."),
              h.a
                .attr("href", AppRoute.Home.href())
                .children("Go to your notes")
            )
        );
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
                h.p
                  .attr("role", "alert")
                  .children(
                    "murmur's server didn't answer. Check the connection and reload the page."
                  )
              )
          ),
      onInitial: () => h.div.class("app"),
      onSuccess: ({ value }) =>
        value === null || !isTimeline(model.route)
          ? SignInPage(h, {})
          : h.div.class("app").children(
              topBar(h, model.route, value, model),
              TimelinePage(h, {
                key: "timeline",
                props: { route: model.route, viewer: value },
              })
            ),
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
