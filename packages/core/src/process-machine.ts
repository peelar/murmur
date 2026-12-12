import { watchActor } from "@fonoteka/capability/actor-watch";
import {
  createEffectActor,
  fromEffect,
  join,
  setupEffect,
} from "@xstate/effect";
import { Data, Effect, Schema } from "effect";
import { types } from "xstate";

import { NoteIdSchema } from "./note.js";
import type { ProcessingFailed } from "./processing-failed.js";
import { ProcessingSteps } from "./processing-steps.js";
import type { NoteRef } from "./processing-steps.js";
import { WorkspaceIdSchema } from "./workspace.js";

export type ProcessOutcome = Data.TaggedEnum<{
  Failed: { readonly error: ProcessingFailed };
  Processed: { readonly ref: NoteRef };
}>;

export const processOutcome = Data.taggedEnum<ProcessOutcome>();

interface ProcessContext {
  readonly outcome: ProcessOutcome | undefined;
  readonly ref: NoteRef;
}

const NoteRefSchema = Schema.Struct({
  noteId: NoteIdSchema,
  workspace: WorkspaceIdSchema,
});

const transcribeAudio = fromEffect({
  effect: ({ input }) =>
    ProcessingSteps.use((steps) => steps.transcribe(input)),
  schemas: { input: NoteRefSchema },
});

const classifyTranscript = fromEffect({
  effect: ({ input }) => ProcessingSteps.use((steps) => steps.classify(input)),
  schemas: { input: NoteRefSchema },
});

const markReady = fromEffect({
  effect: ({ input }) => ProcessingSteps.use((steps) => steps.finish(input)),
  schemas: { input: NoteRefSchema },
});

export const processMachine = setupEffect({
  actors: { classifyTranscript, markReady, transcribeAudio },
  schemas: {
    context: types<ProcessContext>(),
    input: NoteRefSchema,
  },
}).createMachine({
  context: ({ input }) => ({ outcome: undefined, ref: input }),
  initial: "transcribing",
  output: ({ context }) => context.outcome,
  states: {
    classifying: {
      invoke: {
        input: ({ context }) => context.ref,
        onDone: { target: "finishing" },
        onError: {
          context: ({ context, event }) => ({
            ...context,
            outcome: processOutcome.Failed({ error: event.error }),
          }),
          target: "failed",
        },
        src: "classifyTranscript",
      },
    },
    failed: { type: "final" },
    finishing: {
      invoke: {
        input: ({ context }) => context.ref,
        onDone: {
          context: ({ context }) => ({
            ...context,
            outcome: processOutcome.Processed({ ref: context.ref }),
          }),
          target: "ready",
        },
        src: "markReady",
      },
    },
    ready: { type: "final" },
    transcribing: {
      invoke: {
        input: ({ context }) => context.ref,
        onDone: { target: "classifying" },
        onError: {
          context: ({ context, event }) => ({
            ...context,
            outcome: processOutcome.Failed({ error: event.error }),
          }),
          target: "failed",
        },
        src: "transcribeAudio",
      },
    },
  },
});

export const runProcessMachine = Effect.fn("runProcessMachine")(
  function* runProcessMachine(ref: NoteRef) {
    const actor = yield* createEffectActor(processMachine, { input: ref });
    yield* watchActor("processMachine", actor);
    // @effect-diagnostics-next-line anyUnknownInErrorContext:off -- A machine-level error or an early stop is a programming error here: the domain failure travels through the `failed` state, not the actor. A machine's ErrorFrom is unknown by design (statelyai/xstate#5725), so the unknown-error diagnostic is off for this one call and orDie closes it.
    const outcome = yield* join(actor).pipe(Effect.orDie);

    if (outcome === undefined) {
      return yield* Effect.die(
        new Error("processMachine completed without an outcome")
      );
    }

    const steps = yield* ProcessingSteps;

    return yield* processOutcome.$match(outcome, {
      Failed: ({ error }) =>
        steps.fail(ref, error).pipe(Effect.andThen(Effect.fail(error))),
      Processed: () => Effect.void,
    });
  },
  Effect.scoped
);
