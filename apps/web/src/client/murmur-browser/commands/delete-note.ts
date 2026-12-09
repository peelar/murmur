import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class DeleteNote extends UiHttpApi.CommandService<DeleteNote>()(
  "murmur-browser/delete-note",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "deleteNote",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
