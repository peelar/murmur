import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class SearchNotes extends UiHttpApi.QueryService<SearchNotes>()(
  "fonoteka-browser/search-notes",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "searchNotes",
    group: "capabilities",
    staleTime: "10 seconds",
    tags: [NotesTag],
  }
) {}
