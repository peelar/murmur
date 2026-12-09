import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class SetNoteVisibility extends UiHttpApi.CommandService<SetNoteVisibility>()(
  "murmur-browser/set-note-visibility",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "setNoteVisibility",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
