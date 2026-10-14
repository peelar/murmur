import { Context, Schema } from "effect";

import type { DeviceId } from "./device.js";

export const WorkspaceIdSchema = Schema.String.check(
  Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,31}$/u)
).pipe(Schema.brand("WorkspaceId"));

export type WorkspaceId = typeof WorkspaceIdSchema.Type;

export class CurrentWorkspace extends Context.Service<
  CurrentWorkspace,
  { readonly deviceId: DeviceId | null; readonly id: WorkspaceId }
>()("@murmur/core/CurrentWorkspace") {}
