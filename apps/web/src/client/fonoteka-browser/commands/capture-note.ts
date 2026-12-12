import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class CaptureNote extends UiHttpApi.CommandService<CaptureNote>()(
  "fonoteka-browser/capture-note",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "captureNote",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
