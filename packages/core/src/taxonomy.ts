import { Schema } from "effect";

export const TaxonomyEntrySchema = Schema.Struct({
  description: Schema.String.annotate({
    description: "What the operator wrote this tag is for",
  }),
  name: Schema.String.annotate({ description: "Tag name as configured" }),
  tag: Schema.String.annotate({
    description: "Normalized tag as stored on notes",
  }),
});

export type TaxonomyEntry = typeof TaxonomyEntrySchema.Type;
