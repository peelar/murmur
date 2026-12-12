import { implement } from "@fonoteka/capability/implement";
import { Clock, Effect, Option, Schema } from "effect";
import { SecureRandom } from "effect/crypto";

import { AudioArchive } from "./audio-archive.js";
import { wavDurationMs } from "./audio-duration.js";
import { AudioTooLarge } from "./audio-too-large.js";
import { captureNoteContract } from "./contracts.js";
import { EmptyAudio } from "./empty-audio.js";
import { NoteProcessor } from "./note-processor.js";
import { MAX_AUDIO_BYTES, NoteIdSchema } from "./note.js";
import { recordedCapture, Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

type CaptureNoteInput = typeof captureNoteContract.input.Type;

const runCaptureNote = Effect.fn("captureNote")(function* captureNote(
  input: CaptureNoteInput
) {
  if (input.audio.byteLength === 0) {
    return yield* new EmptyAudio({ idempotencyKey: input.idempotencyKey });
  }

  if (input.audio.byteLength > MAX_AUDIO_BYTES) {
    return yield* new AudioTooLarge({
      byteLength: input.audio.byteLength,
      maximum: MAX_AUDIO_BYTES,
    });
  }

  const { deviceId, id: workspace, person } = yield* CurrentWorkspace;
  const vault = yield* Vault;

  const existing = yield* vault.findByIdempotencyKey(
    workspace,
    input.idempotencyKey
  );

  if (Option.isSome(existing)) {
    return { duplicate: true, note: existing.value };
  }

  const random = yield* SecureRandom.SecureRandom;

  const id = yield* random
    .uuidV7()
    .pipe(Effect.flatMap(Schema.decodeEffect(NoteIdSchema)), Effect.orDie);

  const archive = yield* AudioArchive;

  const stored = yield* archive.put(
    workspace,
    id,
    input.contentType,
    input.audio
  );

  const receivedAt = yield* Clock.currentTimeMillis;

  const recorded = yield* vault.recordCapture(workspace, {
    audioKey: stored.audioKey,
    byteLength: stored.byteLength,
    contentType: input.contentType,
    deviceId,
    durationMs: wavDurationMs(input.audio),
    id,
    idempotencyKey: input.idempotencyKey,
    ownerId: person,
    receivedAt,
    recordedAt: input.recordedAt,
    sha256: stored.sha256,
    visibility: input.visibility ?? (person === null ? "workspace" : "private"),
  });

  const processor = yield* NoteProcessor;

  return yield* recordedCapture.$match(recorded, {
    Duplicate: ({ note }) => Effect.succeed({ duplicate: true, note }),
    Recorded: ({ note }) =>
      processor
        .enqueue({ noteId: note.id, workspace })
        .pipe(Effect.as({ duplicate: false, note })),
  });
});

export const captureNote = implement(captureNoteContract, runCaptureNote);
