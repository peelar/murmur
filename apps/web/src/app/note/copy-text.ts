import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { t } from "../../client/i18n/messages.js";

export class CopyText extends Command.Service<CopyText>()("note/copy-text", {
  args: { text: Schema.String },
  error: Schema.String,
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ text }) =>
      Effect.tryPromise({
        catch: () => t.note.copyFailed,
        // @effect-diagnostics-next-line asyncFunction:off -- The clipboard is a native browser promise.
        try: async () => {
          await navigator.clipboard.writeText(text);
        },
      })
    )
  );
}
