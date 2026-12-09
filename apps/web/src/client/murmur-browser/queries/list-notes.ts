import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class ListNotes extends UiHttpApi.QueryService<ListNotes>()(
  "murmur-browser/list-notes",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "listNotes",
    group: "capabilities",
    refetchInterval: "3 seconds",
    staleTime: "3 seconds",
    tags: [NotesTag],
  }
) {}
