import { Schema } from "effect";

export const NoteIdSchema = Schema.String.check(Schema.isUUID(7)).pipe(
  Schema.brand("NoteId")
);

export type NoteId = typeof NoteIdSchema.Type;

export const IdempotencyKeySchema = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("IdempotencyKey")
);

export type IdempotencyKey = typeof IdempotencyKeySchema.Type;

export const AudioContentTypeSchema = Schema.Literals(["audio/wav"]);

export type AudioContentType = typeof AudioContentTypeSchema.Type;

export const MAX_AUDIO_BYTES = 32 * 1024 * 1024;

export const EpochMillis = Schema.Int.check(
  Schema.isBetween({ maximum: 8_640_000_000_000_000, minimum: 0 })
);

export const NoteStateSchema = Schema.Literals([
  "captured",
  "transcribing",
  "classifying",
  "linking",
  "ready",
  "retrying",
  "failed",
]);

export type NoteState = typeof NoteStateSchema.Type;

export const VisibilitySchema = Schema.Literals([
  "workspace",
  "private",
]).annotate({
  description:
    "workspace: everyone with an account can read the note; private: only the person who recorded it",
});

export type Visibility = typeof VisibilitySchema.Type;

export const MAX_TRANSCRIPT_LENGTH = 50_000;

export const TranscriptTextSchema = Schema.Trim.check(
  Schema.isMaxLength(MAX_TRANSCRIPT_LENGTH)
).annotate({ description: "The transcript as the person corrected it" });

export const NoteSchema = Schema.Struct({
  byteLength: Schema.Int,
  contentType: AudioContentTypeSchema,
  deviceId: Schema.NullOr(Schema.String),
  deviceName: Schema.NullOr(Schema.String),
  durationMs: Schema.NullOr(Schema.Int),
  id: NoteIdSchema,
  idempotencyKey: IdempotencyKeySchema,
  newTranscript: Schema.NullOr(Schema.String).annotate({
    description:
      "A transcript made after the shown correction, waiting for the person to use it or keep their correction",
  }),
  ownerId: Schema.NullOr(Schema.String),
  ownerName: Schema.NullOr(Schema.String),
  receivedAt: EpochMillis,
  recordedAt: EpochMillis,
  sha256: Schema.String,
  sharedByLink: Schema.Boolean.annotate({
    description:
      "Anyone who has the note's share link can hear it without an account",
  }),
  state: NoteStateSchema,
  summary: Schema.NullOr(Schema.String),
  tags: Schema.Array(Schema.String),
  title: Schema.NullOr(Schema.String),
  transcript: Schema.NullOr(Schema.String),
  visibility: VisibilitySchema,
});

export type Note = typeof NoteSchema.Type;

export const ExcerptSchema = Schema.Array(
  Schema.Struct({ match: Schema.Boolean, text: Schema.String })
).annotate({
  description:
    "Where the note matched: a passage of its transcript or summary, split into parts, with the parts that matched the query marked",
});

export type Excerpt = typeof ExcerptSchema.Type;

export const SearchHitSchema = Schema.Struct({
  ...NoteSchema.fields,
  excerpt: Schema.NullOr(ExcerptSchema),
});

export type SearchHit = typeof SearchHitSchema.Type;

export const ShareTokenSchema = Schema.String.check(
  Schema.isPattern(/^[0-9a-f]{64}$/u)
).annotate({ description: "The secret from a note's share link" });

export const SharedNoteSchema = Schema.Struct({
  durationMs: Schema.NullOr(Schema.Int),
  recordedAt: EpochMillis,
  recordedBy: Schema.NullOr(Schema.String),
  state: NoteStateSchema,
  summary: Schema.NullOr(Schema.String),
  title: Schema.NullOr(Schema.String),
  transcript: Schema.NullOr(Schema.String),
});

export type SharedNote = typeof SharedNoteSchema.Type;

export interface NewShareLink {
  readonly at: number;
  readonly createdBy: string | null;
  readonly tokenSha256: string;
}

export const NoteCursorSchema = Schema.Struct({
  id: NoteIdSchema,
  receivedAt: EpochMillis,
});

export type NoteCursor = typeof NoteCursorSchema.Type;

export const NotePageSchema = Schema.Struct({
  next: Schema.NullOr(NoteCursorSchema),
  notes: Schema.Array(NoteSchema),
});

export type NotePage = typeof NotePageSchema.Type;

export const PageLimit = Schema.Int.check(
  Schema.isBetween({ maximum: 100, minimum: 1 })
);

export const NewCaptureSchema = Schema.Struct({
  audioKey: Schema.String,
  byteLength: Schema.Int,
  contentType: AudioContentTypeSchema,
  deviceId: Schema.NullOr(Schema.String),
  durationMs: Schema.NullOr(Schema.Int),
  id: NoteIdSchema,
  idempotencyKey: IdempotencyKeySchema,
  ownerId: Schema.NullOr(Schema.String),
  receivedAt: EpochMillis,
  recordedAt: EpochMillis,
  sha256: Schema.String,
  visibility: VisibilitySchema,
});

export type NewCapture = typeof NewCaptureSchema.Type;
