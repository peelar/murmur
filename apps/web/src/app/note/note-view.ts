import type { Note } from "../../client/domain/note.js";
import type { Session } from "../../client/domain/session.js";
import type { IconName } from "../components/icon.js";

export type Audience = "private" | "workspace" | "link";

export interface AudienceOption {
  readonly icon: IconName;
  readonly label: string;
  readonly short: string;
  readonly value: Audience;
}

const ONLY_ME: AudienceOption = {
  icon: "lock",
  label: "Only me",
  short: "Only me",
  value: "private",
};

const FAMILY: AudienceOption = {
  icon: "users",
  label: "Family",
  short: "Family",
  value: "workspace",
};

const ANYONE_WITH_LINK: AudienceOption = {
  icon: "link",
  label: "Anyone with the link",
  short: "Link",
  value: "link",
};

export const AUDIENCES: readonly AudienceOption[] = [
  ONLY_ME,
  FAMILY,
  ANYONE_WITH_LINK,
];

export const audienceOf = (note: Note) =>
  note.visibility === "private" ? ONLY_ME : FAMILY;

export const canChangeAudience = (note: Note, viewer: Session) =>
  note.ownerId === null ? viewer.role === "admin" : note.ownerId === viewer.id;

export const canDelete = (note: Note, viewer: Session) =>
  note.ownerId === viewer.id ||
  (viewer.role === "admin" && note.visibility === "workspace");
