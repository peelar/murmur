import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class DeleteNote extends UiHttpApi.CommandService<DeleteNote>()(
  "fonoteka-browser/delete-note",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "deleteNote",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
