import { captureNote } from "./capture-note.js";
import { deleteNote } from "./delete-note.js";
import { issueDeviceToken, listDevices, revokeDevice } from "./devices.js";
import { editTranscript } from "./edit-transcript.js";
import { getNoteAudio } from "./get-note-audio.js";
import { getNote } from "./get-note.js";
import { listDictionary } from "./list-dictionary.js";
import { listNotes } from "./list-notes.js";
import { listTaxonomy } from "./list-taxonomy.js";
import {
  acceptInvitation,
  invitePerson,
  issuePasswordReset,
  listPeople,
  removePerson,
  resetPassword,
} from "./people-capabilities.js";
import { reprocessNote } from "./reprocess-note.js";
import { searchNotes } from "./search-notes.js";
import { setDictionary } from "./set-dictionary.js";
import { setNoteVisibility } from "./set-note-visibility.js";
import { setTaxonomy } from "./set-taxonomy.js";

export const noteCapabilities = [
  captureNote,
  getNote,
  getNoteAudio,
  listNotes,
  listTaxonomy,
  searchNotes,
] as const;

export const deviceCapabilities = [
  issueDeviceToken,
  listDevices,
  revokeDevice,
] as const;

export const browserCapabilities = [
  ...noteCapabilities,
  deleteNote,
  setNoteVisibility,
  editTranscript,
  ...deviceCapabilities,
] as const;

export const workspaceAdminCapabilities = [
  invitePerson,
  issuePasswordReset,
  listPeople,
  removePerson,
  setTaxonomy,
  listDictionary,
  setDictionary,
] as const;

export const invitationCapabilities = [
  acceptInvitation,
  resetPassword,
] as const;

export const operatorCapabilities = [reprocessNote] as const;

export const capabilities = [
  ...browserCapabilities,
  ...workspaceAdminCapabilities,
  ...invitationCapabilities,
  ...operatorCapabilities,
] as const;
