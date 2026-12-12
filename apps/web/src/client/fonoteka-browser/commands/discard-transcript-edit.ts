import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { NotesTag } from "../../domain/note.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class DiscardTranscriptEdit extends UiHttpApi.CommandService<DiscardTranscriptEdit>()(
  "fonoteka-browser/discard-transcript-edit",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "discardTranscriptEdit",
    group: "capabilities",
    invalidates: () => [NotesTag],
  }
) {}
