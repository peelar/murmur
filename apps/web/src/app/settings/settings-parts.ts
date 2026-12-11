import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import { describeFailure, t } from "../../client/i18n/messages.js";
import type { TaggedFailure } from "../../client/i18n/messages.js";

export const queryError = <A, E extends TaggedFailure>(
  result: AsyncResult.AsyncResult<A, E>
) =>
  Option.match(AsyncResult.error(result), {
    onNone: () => (AsyncResult.isFailure(result) ? t.errors.outOfReach : null),
    onSome: describeFailure,
  });

export const settingsSection = <M>(h: Html.H<M>, id: string, heading: string) =>
  h.section
    .class("settings-section")
    .attr("aria-labelledby", id)
    .children(h.h2.class("settings-heading").attr("id", id).children(heading));

export const errorSlot = <M>(h: Html.H<M>, message: string | null) =>
  h.p
    .class("form-error")
    .attr("role", "alert")
    .children(message ?? "");

export const secretBox = <M>(h: Html.H<M>, label: string, value: string) =>
  h.div
    .class("settings-secret")
    .children(h.p(label), h.code.class("settings-code").children(value));
