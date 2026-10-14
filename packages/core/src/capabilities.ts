import { captureNote } from "./capture-note.js";
import { issueDeviceToken, listDevices, revokeDevice } from "./devices.js";
import { getNoteAudio } from "./get-note-audio.js";
import { getNote } from "./get-note.js";
import { listNotes } from "./list-notes.js";
import { searchNotes } from "./search-notes.js";

export const noteCapabilities = [
  captureNote,
  getNote,
  getNoteAudio,
  listNotes,
  searchNotes,
] as const;

export const adminCapabilities = [
  issueDeviceToken,
  listDevices,
  revokeDevice,
] as const;

export const capabilities = [
  ...noteCapabilities,
  ...adminCapabilities,
] as const;
