import { Schema } from "effect";

import { WorkspaceIdSchema } from "./workspace.js";

export class VaultUnavailable extends Schema.TaggedError<VaultUnavailable>()(
  "VaultUnavailable",
  {
    operation: Schema.String,
    reason: Schema.String,
    workspace: WorkspaceIdSchema,
  }
) {
  override get message(): string {
    return `Vault ${this.workspace} could not ${this.operation}: ${this.reason}`;
  }
}
