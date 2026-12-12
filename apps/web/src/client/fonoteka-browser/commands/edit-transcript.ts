import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class EditTranscript extends UiHttpApi.CommandService<EditTranscript>()(
  "fonoteka-browser/edit-transcript",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "editTranscript",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
