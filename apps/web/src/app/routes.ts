import { Effect, Schema } from "effect";
import { Route } from "effect/ui";

import { NoteIdSchema } from "../client/domain/note.js";

export const SettingsTabSchema = Schema.Literals([
  "people",
  "tags",
  "dictionary",
]);

export type SettingsTab = typeof SettingsTabSchema.Type;

export const ShowSchema = Schema.Literals(["all", "private", "shared"]);

export type Show = typeof ShowSchema.Type;

const timelineSearch = {
  by: Schema.optional(Schema.String),
  q: Schema.optional(Schema.String),
  show: ShowSchema.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("all" as const))
  ),
  tag: Schema.Array(Schema.String).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed([]))
  ),
};

export const AppRoute = Route.union({
  Account: Route.make("/account"),
  Home: Route.make("/", { search: timelineSearch }),
  Import: Route.make("/import"),
  Invite: Route.make("/invite/:token", { params: { token: Schema.String } }),
  NotFound: Route.make("/*"),
  Note: Route.make("/n/:noteId", {
    params: { noteId: NoteIdSchema },
    search: timelineSearch,
  }),
  Record: Route.make("/record"),
  Reset: Route.make("/reset/:token", { params: { token: Schema.String } }),
  Settings: Route.make("/settings"),
  SettingsTab: Route.make("/settings/:tab", {
    params: { tab: SettingsTabSchema },
  }),
  Shared: Route.make("/s/:token", {
    params: {
      token: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/u)),
    },
  }),
});

export const TimelineRoute = AppRoute.subset(["Home", "Note"]);

export type TimelineSearch = (typeof TimelineRoute.Type)["search"];
