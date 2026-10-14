import { Schema } from "effect";

import { NoteIdSchema } from "./note.js";
import { WorkspaceIdSchema } from "./workspace.js";

export class NoteNotFound extends Schema.TaggedError<NoteNotFound>()(
  "NoteNotFound",
  { noteId: NoteIdSchema, workspace: WorkspaceIdSchema }
) {
  override get message(): string {
    return `Note ${this.noteId} does not exist in workspace ${this.workspace}. List notes to find a valid id.`;
  }
}
