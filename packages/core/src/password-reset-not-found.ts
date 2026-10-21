import { Schema } from "effect";

import { WorkspaceIdSchema } from "./workspace.js";

export class PasswordResetNotFound extends Schema.TaggedError<PasswordResetNotFound>()(
  "PasswordResetNotFound",
  { workspace: WorkspaceIdSchema }
) {
  override get message(): string {
    return `No pending password reset in workspace ${this.workspace} matches this link: it is unknown, already used, or expired. Ask an admin for a new one.`;
  }
}
