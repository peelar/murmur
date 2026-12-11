import { Effect, Schema } from "effect";
import { Route } from "effect/ui";

import { NoteIdSchema } from "../client/domain/note.js";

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
  Dictionary: Route.make("/dictionary"),
  Home: Route.make("/", { search: timelineSearch }),
  Invite: Route.make("/invite/:token", { params: { token: Schema.String } }),
  NotFound: Route.make("/*"),
  Note: Route.make("/n/:noteId", {
    params: { noteId: NoteIdSchema },
    search: timelineSearch,
  }),
  Record: Route.make("/record"),
  Reset: Route.make("/reset/:token", { params: { token: Schema.String } }),
  Settings: Route.make("/settings"),
  Tags: Route.make("/tags"),
});

export const TimelineRoute = AppRoute.subset(["Home", "Note"]);

export type TimelineSearch = (typeof TimelineRoute.Type)["search"];
