import { Schema } from "effect";

import { EpochMillis } from "./note.js";

export const NoteProvenanceSchema = Schema.Struct({
  classificationModel: Schema.NullOr(Schema.String),
  correctionModel: Schema.NullOr(Schema.String),
  editedAt: Schema.NullOr(EpochMillis),
  language: Schema.NullOr(Schema.String),
  transcriptModel: Schema.NullOr(Schema.String),
});

export type NoteProvenance = typeof NoteProvenanceSchema.Type;
