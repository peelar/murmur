import { NoteSchema } from "@fonoteka/core";
import { Schema } from "effect";

import type { Note } from "../src/client/domain/note.js";

const decodeNote = Schema.decodeUnknownSync(NoteSchema);

export const makeNote = (
  index: number,
  patch: Partial<Note> & { readonly recordedAt: number }
): Note => {
  const id = `0199${String(index).padStart(4, "0")}-0000-7000-8000-000000000000`;

  return decodeNote({
    byteLength: 1024,
    contentType: "audio/wav",
    deviceId: null,
    deviceName: null,
    durationMs: 12_000,
    id,
    idempotencyKey: id,
    newTranscript: null,
    ownerId: null,
    ownerName: null,
    receivedAt: patch.recordedAt,
    sha256: "0".repeat(64),
    sharedByLink: false,
    state: "ready",
    summary: null,
    tags: [],
    title: null,
    transcript: null,
    visibility: "workspace",
    ...patch,
  });
};
