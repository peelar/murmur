import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class EditTranscript extends UiHttpApi.CommandService<EditTranscript>()(
  "murmur-browser/edit-transcript",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "editTranscript",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
