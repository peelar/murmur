import { Schema } from "effect";

import { WorkspaceIdSchema } from "./workspace.js";

export class InvitationNotFound extends Schema.TaggedError<InvitationNotFound>()(
  "InvitationNotFound",
  { workspace: WorkspaceIdSchema }
) {
  override get message(): string {
    return `No pending invitation in workspace ${this.workspace} matches this link: it is unknown, already used, or expired. Ask an admin for a new one.`;
  }
}
