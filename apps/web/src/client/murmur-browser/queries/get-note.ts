import { browserApi } from "@murmur/core/contracts";
import { AsyncResult } from "effect/reactivity";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class GetNote extends UiHttpApi.QueryService<GetNote>()(
  "murmur-browser/get-note",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "getNote",
    group: "capabilities",
    refetchInterval: (result) =>
      AsyncResult.isSuccess(result) &&
      result.value.state !== "ready" &&
      result.value.state !== "failed"
        ? "3 seconds"
        : undefined,
    staleTime: "3 seconds",
    tags: [NotesTag],
  }
) {}
