import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

export const LEGACY_PAGE = "/legacy.html";

export const legacyHref = (path: string) => `${LEGACY_PAGE}#${path}`;

export const OpenLegacy = Command.make(
  "OpenLegacy",
  { args: { path: Schema.String } },
  ({ path }) =>
    Effect.sync(() => {
      window.location.replace(legacyHref(path));
    })
);
