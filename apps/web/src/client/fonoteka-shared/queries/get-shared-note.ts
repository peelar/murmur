import { sharedNoteApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { FonotekaShared } from "../services/fonoteka-shared.js";

export class GetSharedNote extends UiHttpApi.QueryService<GetSharedNote>()(
  "fonoteka-shared/get-shared-note",
  {
    api: sharedNoteApi.api,
    client: FonotekaShared,
    endpoint: "getSharedNote",
    group: "capabilities",
    staleTime: "3 seconds",
  }
) {}
