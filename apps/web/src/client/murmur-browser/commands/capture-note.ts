import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class CaptureNote extends UiHttpApi.CommandService<CaptureNote>()(
  "murmur-browser/capture-note",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "captureNote",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
