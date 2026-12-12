import { Schema } from "effect";

export class ExportFailed extends Schema.TaggedError<ExportFailed>()(
  "ExportFailed",
  {
    operation: Schema.String,
    path: Schema.String,
    reason: Schema.String,
  }
) {
  override get message(): string {
    return `The export could not ${this.operation} ${this.path}: ${this.reason}. Check that the directory is writable and has room, then run the export again; it rewrites the files it already wrote.`;
  }
}
