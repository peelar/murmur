import { Context, Option, Schema } from "effect";

import type { DeviceId } from "./device.js";
import type { PersonId, Role } from "./person.js";

export const WorkspaceIdSchema = Schema.String.check(
  Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,31}$/u)
).pipe(Schema.brand("WorkspaceId"));

export type WorkspaceId = typeof WorkspaceIdSchema.Type;

export class CurrentWorkspace extends Context.Service<
  CurrentWorkspace,
  {
    readonly deviceId: DeviceId | null;
    readonly id: WorkspaceId;
    readonly person: PersonId | null;
    readonly role: Role;
  }
>()("@fonoteka/core/CurrentWorkspace") {}

export type Caller = CurrentWorkspace["Service"];

export const operator = (id: WorkspaceId): Caller => ({
  deviceId: null,
  id,
  person: null,
  role: "admin",
});

export const isOperator = (caller: Caller) =>
  caller.person === null && caller.role === "admin";

export const deviceOwnerFilter = (
  caller: Caller
): Option.Option<PersonId | null> =>
  caller.role === "admin" ? Option.none() : Option.some(caller.person);

export const canManageDevice = (caller: Caller, owner: string | null) =>
  caller.role === "admin" || (owner !== null && owner === caller.person);

export const noteReader = (caller: Caller): Option.Option<PersonId | null> =>
  isOperator(caller) ? Option.none() : Option.some(caller.person);

interface Owned {
  readonly ownerId: string | null;
  readonly visibility: "private" | "workspace";
}

const owns = (caller: Caller, note: Owned) =>
  note.ownerId !== null && note.ownerId === caller.person;

export const canRead = (caller: Caller, note: Owned) =>
  isOperator(caller) || note.visibility === "workspace" || owns(caller, note);

export const canDelete = (caller: Caller, note: Owned) =>
  owns(caller, note) ||
  isOperator(caller) ||
  (caller.role === "admin" && note.visibility === "workspace");

export const canChangeVisibility = (caller: Caller, note: Owned) =>
  owns(caller, note) ||
  isOperator(caller) ||
  (caller.role === "admin" && note.ownerId === null);

export const canEditTranscript = canChangeVisibility;
