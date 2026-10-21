import { Schema } from "effect";

import { EpochMillis } from "./note.js";
import { PersonIdSchema } from "./person.js";

export const DeviceIdSchema = Schema.String.check(Schema.isUUID(7)).pipe(
  Schema.brand("DeviceId")
);

export type DeviceId = typeof DeviceIdSchema.Type;

export const DeviceNameSchema = Schema.NonEmptyString.check(
  Schema.isMaxLength(64)
);

export const DeviceSchema = Schema.Struct({
  createdAt: EpochMillis,
  id: DeviceIdSchema,
  name: DeviceNameSchema,
  ownerId: Schema.NullOr(PersonIdSchema),
  revokedAt: Schema.NullOr(EpochMillis),
});

export type Device = typeof DeviceSchema.Type;

export const DeviceRecordSchema = Schema.Struct({
  ...DeviceSchema.fields,
  tokenSha256: Schema.String,
});

export type DeviceRecord = typeof DeviceRecordSchema.Type;
