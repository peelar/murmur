import { Schema } from "effect";

export const WorkspaceSettingsSchema = Schema.Struct({
  correctTranscripts: Schema.Boolean.annotate({
    description:
      "Ask the correction model to fix dictionary words after each transcription",
  }),
});

export type WorkspaceSettings = typeof WorkspaceSettingsSchema.Type;

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  correctTranscripts: true,
};

export const WorkspaceSettingsViewSchema = Schema.Struct({
  ...WorkspaceSettingsSchema.fields,
  correctorModel: Schema.NullOr(Schema.String).annotate({
    description:
      "The correction model this server is configured with, or null when correction is not configured",
  }),
});
