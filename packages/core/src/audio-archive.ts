import { Context } from "effect";
import type { Effect } from "effect";

import type { ArchiveUnavailable } from "./archive-unavailable.js";
import type { AudioContentType, NoteId } from "./note.js";
import type { WorkspaceId } from "./workspace.js";

export interface StoredAudio {
  readonly audioKey: string;
  readonly byteLength: number;
  readonly sha256: string;
}

export class AudioArchive extends Context.Service<
  AudioArchive,
  {
    readonly put: (
      workspace: WorkspaceId,
      noteId: NoteId,
      contentType: AudioContentType,
      bytes: Uint8Array
    ) => Effect.Effect<StoredAudio, ArchiveUnavailable>;
    readonly get: (
      workspace: WorkspaceId,
      audioKey: string
    ) => Effect.Effect<Uint8Array, ArchiveUnavailable>;
    readonly remove: (
      workspace: WorkspaceId,
      audioKey: string
    ) => Effect.Effect<void, ArchiveUnavailable>;
  }
>()("@fonoteka/core/AudioArchive") {}
