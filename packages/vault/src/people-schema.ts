import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
};

export const people = sqliteTable("people", {
  email: text().notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .notNull()
    .default(false),
  id: text().primaryKey(),
  image: text(),
  name: text().notNull(),
  role: text().notNull().default("member"),
  ...timestamps,
});

export const sessions = sqliteTable("sessions", {
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  id: text().primaryKey(),
  ipAddress: text("ip_address"),
  token: text().notNull().unique(),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => people.id),
  ...timestamps,
});

export const accounts = sqliteTable("accounts", {
  accessToken: text("access_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", {
    mode: "timestamp_ms",
  }),
  accountId: text("account_id").notNull(),
  id: text().primaryKey(),
  idToken: text("id_token"),
  password: text(),
  providerId: text("provider_id").notNull(),
  refreshToken: text("refresh_token"),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", {
    mode: "timestamp_ms",
  }),
  scope: text(),
  userId: text("user_id")
    .notNull()
    .references(() => people.id),
  ...timestamps,
});

export const verifications = sqliteTable("verifications", {
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  ...timestamps,
});

export const invitations = sqliteTable("invitations", {
  acceptedAt: integer("accepted_at"),
  createdAt: integer("created_at").notNull(),
  email: text(),
  expiresAt: integer("expires_at").notNull(),
  id: text().primaryKey(),
  invitedBy: text("invited_by"),
  personId: text("person_id"),
  role: text().notNull(),
  tokenSha256: text("token_sha256").notNull().unique(),
});

export const passwordResets = sqliteTable("password_resets", {
  createdAt: integer("created_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
  id: text().primaryKey(),
  personId: text("person_id").notNull(),
  tokenSha256: text("token_sha256").notNull().unique(),
  usedAt: integer("used_at"),
});

export const authSchema = {
  account: accounts,
  session: sessions,
  user: people,
  verification: verifications,
};
