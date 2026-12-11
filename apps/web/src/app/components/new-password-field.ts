import { Redacted } from "effect";
import type { Html } from "effect/ui/html";

import { t } from "../../client/i18n/messages.js";

export const MIN_PASSWORD = 12;

export const MAX_PASSWORD = 128;

const HINT_ID = "new-password-hint";

export const newPasswordField = <M>(
  h: Html.H<M>,
  options: {
    readonly label: string;
    readonly onChange: (value: Redacted.Redacted) => M;
    readonly value: Redacted.Redacted;
  }
) =>
  h.div.class("field").children(
    h.label.class("field").children(
      h.span.class("field-label").children(options.label),
      h.input
        .class("field-input")
        .attrs({
          "aria-describedby": HINT_ID,
          autocomplete: "new-password",
          maxlength: String(MAX_PASSWORD),
          minlength: String(MIN_PASSWORD),
          name: "password",
          required: "",
          type: "password",
        })
        .value(Redacted.value(options.value))
        .on("input", ({ value }) => options.onChange(Redacted.make(value)))
    ),
    h.p
      .class("field-hint")
      .attr("id", HINT_ID)
      .children(t.auth.passwordHint(MIN_PASSWORD))
  );
