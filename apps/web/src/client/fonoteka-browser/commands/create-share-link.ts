import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class CreateShareLink extends UiHttpApi.CommandService<CreateShareLink>()(
  "fonoteka-browser/create-share-link",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "createShareLink",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
