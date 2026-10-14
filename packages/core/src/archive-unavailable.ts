import { Schema } from "effect";

import { WorkspaceIdSchema } from "./workspace.js";

export class ArchiveUnavailable extends Schema.TaggedError<ArchiveUnavailable>()(
  "ArchiveUnavailable",
  {
    operation: Schema.String,
    reason: Schema.String,
    workspace: WorkspaceIdSchema,
  }
) {
  override get message(): string {
    return `Audio archive for ${this.workspace} could not ${this.operation}: ${this.reason}`;
  }
}
