import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class SearchNotes extends UiHttpApi.QueryService<SearchNotes>()(
  "murmur-browser/search-notes",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "searchNotes",
    group: "capabilities",
    staleTime: "10 seconds",
    tags: [NotesTag],
  }
) {}
