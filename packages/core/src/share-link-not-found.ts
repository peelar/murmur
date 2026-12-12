import { Schema } from "effect";

import { WorkspaceIdSchema } from "./workspace.js";

export class ShareLinkNotFound extends Schema.TaggedError<ShareLinkNotFound>()(
  "ShareLinkNotFound",
  { workspace: WorkspaceIdSchema }
) {
  override get message(): string {
    return `No note in workspace ${this.workspace} is shared by this link: it is unknown or was switched off. Ask the person who sent it for a new one.`;
  }
}
