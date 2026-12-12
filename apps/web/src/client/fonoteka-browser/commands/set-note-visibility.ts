import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class SetNoteVisibility extends UiHttpApi.CommandService<SetNoteVisibility>()(
  "fonoteka-browser/set-note-visibility",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "setNoteVisibility",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
