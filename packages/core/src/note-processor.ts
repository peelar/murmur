import { Context, Effect, Layer, Queue } from "effect";

import { runProcessMachine } from "./process-machine.js";
import { ProcessingSteps } from "./processing-steps.js";
import type { NoteRef } from "./processing-steps.js";
import { Transcriber } from "./transcriber.js";
import type { VaultUnavailable } from "./vault-unavailable.js";
import { Vault } from "./vault.js";
import type { WorkspaceId } from "./workspace.js";

const RESUME_LIMIT = 100;

export class NoteProcessor extends Context.Service<
  NoteProcessor,
  {
    readonly enqueue: (ref: NoteRef) => Effect.Effect<void>;
    readonly resume: (
      workspace: WorkspaceId
    ) => Effect.Effect<number, VaultUnavailable>;
  }
>()("@fonoteka/core/NoteProcessor", {
  make: Effect.gen(function* makeNoteProcessor() {
    const vault = yield* Vault;
    const transcriber = yield* Transcriber;
    const steps = yield* ProcessingSteps;
    const queue = yield* Queue.unbounded<NoteRef>();

    const processOne = (ref: NoteRef) =>
      runProcessMachine(ref).pipe(
        Effect.provideService(ProcessingSteps, steps),
        // oxlint-disable-next-line promise/prefer-await-to-callbacks -- Oxlint mistakes this Effect handler for an async Promise callback.
        Effect.catchTag("ProcessingFailed", (error) =>
          Effect.logWarning(error.message)
        )
      );

    yield* Queue.take(queue).pipe(
      Effect.flatMap(processOne),
      Effect.forever,
      Effect.forkScoped
    );

    const enqueue = (ref: NoteRef) =>
      transcriber.enabled
        ? Queue.offer(queue, ref).pipe(Effect.asVoid)
        : Effect.void;

    const resume = Effect.fn("NoteProcessor.resume")(function* resume(
      workspace: WorkspaceId
    ) {
      if (!transcriber.enabled) {
        return 0;
      }

      const pending = yield* vault.findUnfinished(workspace, RESUME_LIMIT);

      yield* Effect.all(
        pending.map((noteId) => enqueue({ noteId, workspace }))
      );

      return pending.length;
    });

    return { enqueue, resume } as const;
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
