import { implement } from "@fonoteka/capability/implement";
import { Effect, Option } from "effect";

import { AudioArchive } from "./audio-archive.js";
import { getNoteAudioContract } from "./contracts.js";
import { NoteNotFound } from "./note-not-found.js";
import { Vault } from "./vault.js";
import { visibleNote } from "./visible-note.js";
import { CurrentWorkspace } from "./workspace.js";

type GetNoteAudioInput = typeof getNoteAudioContract.input.Type;

const runGetNoteAudio = Effect.fn("getNoteAudio")(function* getNoteAudio({
  noteId,
}: GetNoteAudioInput) {
  yield* visibleNote(noteId);

  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;
  const archive = yield* AudioArchive;
  const audioKey = yield* vault.findAudioKey(workspace, noteId);

  if (Option.isNone(audioKey)) {
    return yield* new NoteNotFound({ noteId, workspace });
  }

  return yield* archive.get(workspace, audioKey.value);
});

export const getNoteAudio = implement(getNoteAudioContract, runGetNoteAudio);
