import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class DiscardTranscriptEdit extends UiHttpApi.CommandService<DiscardTranscriptEdit>()(
  "murmur-browser/discard-transcript-edit",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "discardTranscriptEdit",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
