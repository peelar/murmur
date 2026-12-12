import { implement } from "@fonoteka/capability/implement";
import { Clock, Effect, Option } from "effect";
import { SecureRandom } from "effect/crypto";

import { AudioArchive } from "./audio-archive.js";
import {
  createShareLinkContract,
  getSharedNoteAudioContract,
  getSharedNoteContract,
} from "./contracts.js";
import { sha256Hex } from "./digest.js";
import { NoteNotFound } from "./note-not-found.js";
import { ShareLinkNotFound } from "./share-link-not-found.js";
import { Vault } from "./vault.js";
import { visibleNote } from "./visible-note.js";
import { canChangeVisibility, CurrentWorkspace } from "./workspace.js";

export const sharedNotePath = (token: string) => `/#/s/${token}`;

const mintToken = Effect.gen(function* mintToken() {
  const random = yield* SecureRandom.SecureRandom;

  const halves = yield* Effect.all([random.uuidV4(), random.uuidV4()]).pipe(
    Effect.orDie
  );

  return halves.join("").replaceAll("-", "");
});

const digest = (token: string) => sha256Hex(new TextEncoder().encode(token));

type CreateInput = typeof createShareLinkContract.input.Type;

const runCreateShareLink = Effect.fn("createShareLink")(
  function* createShareLink({ noteId }: CreateInput) {
    const caller = yield* CurrentWorkspace;
    const note = yield* visibleNote(noteId);

    if (!canChangeVisibility(caller, note)) {
      return yield* new NoteNotFound({ noteId, workspace: caller.id });
    }

    const vault = yield* Vault;
    const token = yield* mintToken;

    const shared = yield* vault.shareByLink(caller.id, noteId, {
      at: yield* Clock.currentTimeMillis,
      createdBy: caller.person,
      tokenSha256: yield* digest(token),
    });

    if (Option.isNone(shared)) {
      return yield* new NoteNotFound({ noteId, workspace: caller.id });
    }

    return { note: shared.value, path: sharedNotePath(token), token };
  }
);

const noteBehind = Effect.fn("noteBehindShareLink")(function* noteBehind(
  token: string
) {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;
  const found = yield* vault.findSharedNote(workspace, yield* digest(token));

  if (Option.isNone(found)) {
    return yield* new ShareLinkNotFound({ workspace });
  }

  return found.value;
});

type SharedInput = typeof getSharedNoteContract.input.Type;

const runGetSharedNote = Effect.fn("getSharedNote")(function* getSharedNote({
  token,
}: SharedInput) {
  const note = yield* noteBehind(token);

  return {
    durationMs: note.durationMs,
    recordedAt: note.recordedAt,
    recordedBy: note.ownerName ?? note.deviceName,
    state: note.state,
    summary: note.summary,
    title: note.title,
    transcript: note.transcript,
  };
});

const runGetSharedNoteAudio = Effect.fn("getSharedNoteAudio")(
  function* getSharedNoteAudio({ token }: SharedInput) {
    const note = yield* noteBehind(token);
    const { id: workspace } = yield* CurrentWorkspace;
    const vault = yield* Vault;
    const archive = yield* AudioArchive;
    const audioKey = yield* vault.findAudioKey(workspace, note.id);

    if (Option.isNone(audioKey)) {
      return yield* new ShareLinkNotFound({ workspace });
    }

    return yield* archive.get(workspace, audioKey.value);
  }
);

export const createShareLink = implement(
  createShareLinkContract,
  runCreateShareLink
);

export const getSharedNote = implement(getSharedNoteContract, runGetSharedNote);

export const getSharedNoteAudio = implement(
  getSharedNoteAudioContract,
  runGetSharedNoteAudio
);
