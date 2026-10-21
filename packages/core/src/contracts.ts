import { defineContract } from "@murmur/capability/contract";
import { Schema } from "effect";

import { ArchiveUnavailable } from "./archive-unavailable.js";
import { AudioTooLarge } from "./audio-too-large.js";
import { DeviceIdSchema, DeviceNameSchema, DeviceSchema } from "./device.js";
import { EmptyAudio } from "./empty-audio.js";
import { NoteNotFound } from "./note-not-found.js";
import {
  AudioContentTypeSchema,
  EpochMillis,
  IdempotencyKeySchema,
  NoteIdSchema,
  NotePageSchema,
  NoteSchema,
  PageLimit,
} from "./note.js";
import { ProcessingFailed } from "./processing-failed.js";
import { TagListSchema, TaxonomyEntrySchema } from "./taxonomy.js";
import { VaultUnavailable } from "./vault-unavailable.js";

export const CaptureResult = Schema.Struct({
  duplicate: Schema.Boolean,
  note: NoteSchema,
});

export const captureNoteContract = defineContract("captureNote", {
  annotations: { idempotent: true },
  description:
    "Store one voice recording as a new note. Replaying the same idempotencyKey returns the existing note and writes nothing.",
  failure: Schema.Union([
    AudioTooLarge,
    EmptyAudio,
    ArchiveUnavailable,
    VaultUnavailable,
  ]),
  http: {
    body: { contentType: "audio/wav", field: "audio" },
    method: "POST",
    path: "/notes",
  },
  input: Schema.Struct({
    audio: Schema.Uint8Array,
    contentType: AudioContentTypeSchema,
    idempotencyKey: IdempotencyKeySchema.annotate({
      description: "UUID the device generates once per recording",
    }),
    recordedAt: EpochMillis.annotate({
      description: "Device clock at the start of the recording, epoch ms",
    }),
  }),
  output: CaptureResult,
});

export const getNoteContract = defineContract("getNote", {
  annotations: { idempotent: true, readOnly: true },
  description: "Read one note by id",
  failure: Schema.Union([NoteNotFound, VaultUnavailable]),
  http: { method: "GET", path: "/notes/:noteId" },
  input: Schema.Struct({ noteId: NoteIdSchema }),
  output: NoteSchema,
});

export const reprocessNoteContract = defineContract("reprocessNote", {
  description:
    "Rebuild a finished note's transcription and enabled derivations from its stored audio, using the current providers. Waits for processing to finish.",
  failure: Schema.Union([NoteNotFound, VaultUnavailable, ProcessingFailed]),
  input: Schema.Struct({ noteId: NoteIdSchema }),
  needsApproval: true,
  output: NoteSchema,
});

export const listNotesContract = defineContract("listNotes", {
  annotations: { idempotent: true, readOnly: true },
  description:
    "List notes newest first. Pass the returned next cursor to read the following page.",
  failure: VaultUnavailable,
  input: Schema.Struct({
    after: Schema.optional(
      Schema.Struct({ id: NoteIdSchema, receivedAt: EpochMillis })
    ),
    limit: PageLimit,
  }),
  output: NotePageSchema,
});

export const getNoteAudioContract = defineContract("getNoteAudio", {
  annotations: { idempotent: true, readOnly: true },
  description: "Read the original recording of a note",
  failure: Schema.Union([NoteNotFound, ArchiveUnavailable, VaultUnavailable]),
  http: {
    method: "GET",
    path: "/notes/:noteId/audio",
    response: { contentType: "audio/wav" },
  },
  input: Schema.Struct({ noteId: NoteIdSchema }),
  output: Schema.Uint8Array,
});

export const issueDeviceTokenContract = defineContract("issueDeviceToken", {
  description:
    "Register a device and mint its bearer token. The token is shown once and cannot be recovered.",
  failure: VaultUnavailable,
  input: Schema.Struct({ name: DeviceNameSchema }),
  needsApproval: true,
  output: Schema.Struct({
    deviceId: DeviceIdSchema,
    token: Schema.String,
    workspace: Schema.String,
  }),
});

export const revokeDeviceContract = defineContract("revokeDevice", {
  annotations: { destructive: true, idempotent: true },
  description: "Revoke a device so its token stops working",
  failure: VaultUnavailable,
  input: Schema.Struct({ deviceId: DeviceIdSchema }),
  needsApproval: true,
  output: Schema.Struct({ revoked: Schema.Boolean }),
});

export const listDevicesContract = defineContract("listDevices", {
  annotations: { idempotent: true, readOnly: true },
  description: "List registered devices, including revoked ones",
  failure: VaultUnavailable,
  input: Schema.Struct({}),
  output: Schema.Struct({ devices: Schema.Array(DeviceSchema) }),
});

export const deleteNoteContract = defineContract("deleteNote", {
  annotations: { destructive: true, idempotent: true },
  description:
    "Delete a note: its capture record, every derivation, and its recording. Deleting a note that is already gone changes nothing.",
  failure: Schema.Union([ArchiveUnavailable, VaultUnavailable]),
  http: { method: "DELETE", path: "/notes/:noteId" },
  input: Schema.Struct({ noteId: NoteIdSchema }),
  needsApproval: true,
  output: Schema.Struct({ deleted: Schema.Boolean }),
});

export const listTaxonomyContract = defineContract("listTaxonomy", {
  annotations: { idempotent: true, readOnly: true },
  description:
    "List the tags notes are filed under, in order, with the colour each keeps. Empty until tags are set, and notes are not classified while it is empty.",
  failure: VaultUnavailable,
  http: { method: "GET", path: "/taxonomy" },
  input: Schema.Struct({}),
  output: Schema.Struct({ tags: Schema.Array(TaxonomyEntrySchema) }),
});

export const setTaxonomyContract = defineContract("setTaxonomy", {
  annotations: { idempotent: true },
  description:
    "Replace the tags notes are filed under with this ordered list. A tag whose name matches an existing one keeps its colour. Tags left out are no longer offered to the classifier; notes already filed under them keep them. An empty list turns classification off.",
  failure: VaultUnavailable,
  http: { method: "PUT", path: "/taxonomy" },
  input: Schema.Struct({ tags: TagListSchema }),
  output: Schema.Struct({ tags: Schema.Array(TaxonomyEntrySchema) }),
});

export const searchNotesContract = defineContract("searchNotes", {
  annotations: { idempotent: true, readOnly: true },
  description:
    "Full-text search over transcripts, titles, summaries, and tags. Words match by stem, and the last word matches as a prefix.",
  failure: VaultUnavailable,
  http: { method: "GET", path: "/search" },
  input: Schema.Struct({
    limit: PageLimit,
    query: Schema.NonEmptyString.check(Schema.isMaxLength(200)),
  }),
  output: Schema.Struct({ notes: Schema.Array(NoteSchema) }),
});
