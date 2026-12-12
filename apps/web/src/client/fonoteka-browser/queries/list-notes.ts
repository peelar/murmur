import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class ListNotes extends UiHttpApi.QueryService<ListNotes>()(
  "fonoteka-browser/list-notes",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "listNotes",
    group: "capabilities",
    refetchInterval: "3 seconds",
    staleTime: "3 seconds",
    tags: [NotesTag],
  }
) {}
