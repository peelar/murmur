import { implement } from "@murmur/capability/implement";
import { Effect } from "effect";

import { reprocessNoteContract } from "./contracts.js";
import { getNote } from "./get-note.js";
import { runProcessMachine } from "./process-machine.js";
import { ProcessingFailed } from "./processing-failed.js";
import { Transcriber } from "./transcriber.js";
import { CurrentWorkspace } from "./workspace.js";

type ReprocessNoteInput = typeof reprocessNoteContract.input.Type;

const runReprocessNote = Effect.fn("reprocessNote")(function* reprocessNote({
  noteId,
}: ReprocessNoteInput) {
  const note = yield* getNote.handler({ noteId });
  const transcriber = yield* Transcriber;

  if (
    !transcriber.enabled ||
    (note.state !== "ready" && note.state !== "failed")
  ) {
    return yield* new ProcessingFailed({
      noteId,
      reason: transcriber.enabled
        ? "The note is not finished. Wait for processing to finish before reprocessing it."
        : "No transcriber is configured. Set MURMUR_TRANSCRIBER_URL before reprocessing a note.",
      step: "transcribing",
    });
  }

  const { id: workspace } = yield* CurrentWorkspace;
  yield* runProcessMachine({ noteId, workspace });

  return yield* getNote.handler({ noteId });
});

export const reprocessNote = implement(reprocessNoteContract, runReprocessNote);
