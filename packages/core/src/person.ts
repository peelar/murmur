import { Schema } from "effect";

import { EpochMillis } from "./note.js";

export const PersonIdSchema = Schema.String.check(
  Schema.isPattern(/^[A-Za-z0-9_-]{1,64}$/u)
).pipe(Schema.brand("PersonId"));

export type PersonId = typeof PersonIdSchema.Type;

export const RoleSchema = Schema.Literals(["admin", "member"]);

export type Role = typeof RoleSchema.Type;

export const EmailSchema = Schema.String.check(
  Schema.isMaxLength(254),
  Schema.isPattern(/^[^\s@]+@[^\s@]+$/u)
);

export const PersonNameSchema = Schema.NonEmptyString.check(
  Schema.isMaxLength(80)
);

export const PasswordSchema = Schema.String.check(
  Schema.isMinLength(12),
  Schema.isMaxLength(128)
).annotate({ description: "At least 12 characters" });

export const PersonSchema = Schema.Struct({
  createdAt: EpochMillis,
  email: EmailSchema,
  id: PersonIdSchema,
  name: PersonNameSchema,
  role: RoleSchema,
});

export type Person = typeof PersonSchema.Type;

export const InvitationIdSchema = Schema.String.check(Schema.isUUID(7)).pipe(
  Schema.brand("InvitationId")
);

export type InvitationId = typeof InvitationIdSchema.Type;

export const InvitationTokenSchema = Schema.String.check(
  Schema.isPattern(/^[0-9a-f]{64}$/u)
).annotate({ description: "The secret from the invitation link" });

export interface NewInvitation {
  readonly createdAt: number;
  readonly email: string | null;
  readonly expiresAt: number;
  readonly id: InvitationId;
  readonly invitedBy: PersonId | null;
  readonly role: Role;
  readonly tokenSha256: string;
}

export interface Acceptance {
  readonly at: number;
  readonly email: string;
  readonly name: string;
  readonly password: string;
  readonly tokenSha256: string;
}

export interface NewPasswordReset {
  readonly createdAt: number;
  readonly expiresAt: number;
  readonly id: InvitationId;
  readonly personId: PersonId;
  readonly tokenSha256: string;
}

export interface PasswordChange {
  readonly at: number;
  readonly password: string;
  readonly tokenSha256: string;
}
