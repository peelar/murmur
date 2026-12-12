import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class ReprocessNote extends UiHttpApi.CommandService<ReprocessNote>()(
  "fonoteka-browser/reprocess-note",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "reprocessNote",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
