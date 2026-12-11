import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class ReprocessNote extends UiHttpApi.CommandService<ReprocessNote>()(
  "murmur-browser/reprocess-note",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "reprocessNote",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
