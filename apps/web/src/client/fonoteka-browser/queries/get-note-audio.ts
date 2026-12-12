import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class GetNoteAudio extends UiHttpApi.QueryService<GetNoteAudio>()(
  "fonoteka-browser/get-note-audio",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "getNoteAudio",
    group: "capabilities",
    staleTime: Infinity,
  }
) {}
