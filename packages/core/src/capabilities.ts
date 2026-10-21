import { captureNote } from "./capture-note.js";
import { deleteNote } from "./delete-note.js";
import { issueDeviceToken, listDevices, revokeDevice } from "./devices.js";
import { getNoteAudio } from "./get-note-audio.js";
import { getNote } from "./get-note.js";
import { listNotes } from "./list-notes.js";
import { listTaxonomy } from "./list-taxonomy.js";
import { reprocessNote } from "./reprocess-note.js";
import { searchNotes } from "./search-notes.js";
import { setTaxonomy } from "./set-taxonomy.js";

export const noteCapabilities = [
  captureNote,
  getNote,
  getNoteAudio,
  listNotes,
  listTaxonomy,
  searchNotes,
] as const;

export const managementCapabilities = [deleteNote, setTaxonomy] as const;

export const browserCapabilities = [
  ...noteCapabilities,
  ...managementCapabilities,
] as const;

export const adminCapabilities = [
  issueDeviceToken,
  listDevices,
  revokeDevice,
  reprocessNote,
] as const;

export const capabilities = [
  ...noteCapabilities,
  ...managementCapabilities,
  ...adminCapabilities,
] as const;
