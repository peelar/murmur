import { sharedNoteApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { MurmurShared } from "../services/murmur-shared.js";

export class GetSharedNote extends UiHttpApi.QueryService<GetSharedNote>()(
  "murmur-shared/get-shared-note",
  {
    api: sharedNoteApi.api,
    client: MurmurShared,
    endpoint: "getSharedNote",
    group: "capabilities",
    staleTime: "3 seconds",
  }
) {}
