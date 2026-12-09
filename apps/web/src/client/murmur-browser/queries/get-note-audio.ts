import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { MurmurBrowser } from "../services/murmur-browser.js";

export class GetNoteAudio extends UiHttpApi.QueryService<GetNoteAudio>()(
  "murmur-browser/get-note-audio",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "getNoteAudio",
    group: "capabilities",
    staleTime: Infinity,
  }
) {}
