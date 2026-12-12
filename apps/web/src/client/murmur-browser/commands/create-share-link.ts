import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class CreateShareLink extends UiHttpApi.CommandService<CreateShareLink>()(
  "murmur-browser/create-share-link",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "createShareLink",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
