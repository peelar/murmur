import { expect, it } from "@effect/vitest";
import { localAudioArchiveLayer } from "@fonoteka/audio";
import { Approval } from "@fonoteka/capability";
import {
  AudioArchive,
  Classifier,
  ClassificationFailed,
  CorrectionFailed,
  Corrector,
  discardTranscriptEdit,
  editTranscript,
  setWorkspaceSettings,
  CurrentWorkspace,
  deleteNote,
  getNote,
  getNoteAudio,
  IdempotencyKeySchema,
  captureNote,
  NoteProcessor,
  operator,
  ProcessingSteps,
  reprocessNote,
  Vault,
  searchNotes,
  Summarizer,
  setDictionary,
  setTaxonomy,
  Transcriber,
  TranscriptionFailed,
  WorkspaceIdSchema,
} from "@fonoteka/core";
import type { NoteId } from "@fonoteka/core";
import { localVaultLayer } from "@fonoteka/vault";
import {
  Effect,
  FileSystem,
  Layer,
  Option,
  Ref,
  Schedule,
  Schema,
} from "effect";

import { nodePlatform } from "../src/node-platform.js";
import { testAuth } from "./fixtures.js";

const workspace = Schema.decodeSync(WorkspaceIdSchema)("pipeline");

const key = Schema.decodeSync(IdempotencyKeySchema)(
  "6f1e7c3d-8a4b-4c2d-9e4f-5a6b0199a3b2"
);

const wav = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0]);

const workingTranscriber = Layer.succeed(Transcriber, {
  enabled: true,
  transcribe: () =>
    Effect.succeed({
      language: "en",
      model: "fake-stt",
      text: "remember to plant tomatoes along the south fence",
    }),
});

const workingClassifier = Layer.succeed(Classifier, {
  classify: () =>
    Effect.succeed({
      model: "fake-tags",
      tags: ["Garden Plans", "garden plans", "  ", "Tomatoes!"],
    }),
  enabled: true,
});

const workingSummarizer = Layer.succeed(Summarizer, {
  enabled: true,
  summarize: () =>
    Effect.succeed({
      model: "fake-text",
      summary: "Where the tomatoes go.",
      title: "Tomato planting",
    }),
});

const brokenTranscriber = Layer.succeed(Transcriber, {
  enabled: true,
  transcribe: () =>
    Effect.fail(new TranscriptionFailed({ reason: "provider is down" })),
});

const brokenClassifier = Layer.succeed(Classifier, {
  classify: () =>
    Effect.fail(new ClassificationFailed({ reason: "model overloaded" })),
  enabled: true,
});

const vaultFor = (
  providers: Layer.Layer<Transcriber | Classifier>,
  summarizer = Summarizer.disabledLayer,
  corrector: Layer.Layer<Corrector> = Corrector.disabledLayer
) =>
  Layer.unwrap(
    Effect.gen(function* provisionVault() {
      const fileSystem = yield* FileSystem.FileSystem;
      const directory = yield* fileSystem.makeTempDirectoryScoped();

      const foundations = Layer.mergeAll(
        localVaultLayer({ auth: testAuth, directory }),
        localAudioArchiveLayer({ directory }),
        providers,
        summarizer,
        corrector
      );

      return NoteProcessor.layer.pipe(
        Layer.provideMerge(ProcessingSteps.layer),
        Layer.provideMerge(foundations),
        Layer.provideMerge(Layer.succeed(CurrentWorkspace, operator(workspace)))
      );
    })
  ).pipe(Layer.provideMerge(nodePlatform));

const capture = captureNote.handler({
  audio: wav,
  contentType: "audio/wav",
  idempotencyKey: key,
  recordedAt: 1_760_000_000_000,
});

const fileUnderGardenTags = setTaxonomy.handler({
  tags: [
    { description: "Plans for the garden", name: "Garden Plans" },
    { description: "Growing tomatoes", name: "Tomatoes" },
  ],
});

const untilSettled = (noteId: NoteId) =>
  getNote.handler({ noteId }).pipe(
    Effect.repeat({
      schedule: Schedule.spaced("20 millis"),
      until: (note) => note.state === "ready" || note.state === "failed",
    }),
    Effect.timeout("15 seconds")
  );

it.live("turns a capture into a titled, tagged, searchable note", () =>
  Effect.gen(function* fullPipeline() {
    yield* fileUnderGardenTags;
    const { note } = yield* capture;
    const settled = yield* untilSettled(note.id);

    expect(settled.state).toBe("ready");
    expect(settled.transcript).toBe(
      "remember to plant tomatoes along the south fence"
    );
    expect(settled.title).toBe("Tomato planting");
    expect(settled.summary).toBe("Where the tomatoes go.");
    expect(settled.tags).toEqual(["garden-plans", "tomatoes"]);

    const byStem = yield* searchNotes.handler({
      limit: 10,
      query: "planting tomato",
    });

    const byPrefix = yield* searchNotes.handler({ limit: 10, query: "fen" });
    const miss = yield* searchNotes.handler({ limit: 10, query: "spaceship" });

    const hostile = yield* searchNotes.handler({
      limit: 10,
      query: '"; DROP TABLE notes; -- (',
    });

    expect(byStem.notes.map((found) => found.id)).toEqual([note.id]);
    expect(byPrefix.notes.map((found) => found.id)).toEqual([note.id]);
    expect(miss.notes).toEqual([]);
    expect(hostile.notes).toEqual([]);
  }).pipe(
    Effect.provide(
      vaultFor(
        Layer.merge(workingTranscriber, workingClassifier),
        workingSummarizer
      )
    )
  )
);

it.live(
  "keeps the recording and records the failure when transcription fails",
  () =>
    Effect.gen(function* transcriptionFails() {
      const { note } = yield* capture;
      const settled = yield* untilSettled(note.id);

      expect(settled.state).toBe("failed");
      expect(settled.byteLength).toBe(wav.byteLength);
      expect(settled.transcript).toBeNull();
    }).pipe(
      Effect.provide(
        vaultFor(Layer.merge(brokenTranscriber, workingClassifier))
      )
    )
);

it.live("keeps the transcript when classification fails", () =>
  Effect.gen(function* classificationFails() {
    yield* fileUnderGardenTags;
    const { note } = yield* capture;
    const settled = yield* untilSettled(note.id);

    expect(settled.state).toBe("failed");
    expect(settled.transcript).toBe(
      "remember to plant tomatoes along the south fence"
    );
    expect(settled.title).toBeNull();

    const found = yield* searchNotes.handler({ limit: 10, query: "tomatoes" });

    expect(found.notes.map((hit) => hit.id)).toEqual([note.id]);
  }).pipe(
    Effect.provide(vaultFor(Layer.merge(workingTranscriber, brokenClassifier)))
  )
);

it.live(
  "does not classify, and still finishes the note, while the vault has no tags",
  () =>
    Effect.gen(function* withoutTags() {
      const { note } = yield* capture;
      const settled = yield* untilSettled(note.id);

      expect(settled.state).toBe("ready");
      expect(settled.transcript).toBe(
        "remember to plant tomatoes along the south fence"
      );
      expect(settled.title).toBeNull();
      expect(settled.tags).toEqual([]);
    }).pipe(
      Effect.provide(
        vaultFor(Layer.merge(workingTranscriber, brokenClassifier))
      )
    )
);

const echoingClassifier = Layer.succeed(Classifier, {
  classify: (_, tags) =>
    Effect.succeed({
      model: "echo",
      tags: tags.map((entry) => entry.tag),
    }),
  enabled: true,
});

it.live("offers the classifier the tags set when each note is processed", () =>
  Effect.gen(function* followsTheTags() {
    yield* fileUnderGardenTags;
    const first = yield* capture;
    const firstSettled = yield* untilSettled(first.note.id);

    yield* setTaxonomy.handler({
      tags: [{ description: "Weather", name: "Rain" }],
    });

    const second = yield* captureNote.handler({
      audio: wav,
      contentType: "audio/wav",
      idempotencyKey: yield* Schema.decodeEffect(IdempotencyKeySchema)(
        "7a2f8d4e-9b5c-4d3e-8f6a-6b7c1abb4c3d"
      ),
      recordedAt: 1_760_000_000_001,
    });

    const secondSettled = yield* untilSettled(second.note.id);

    expect(firstSettled.tags).toEqual(["garden-plans", "tomatoes"]);
    expect(secondSettled.tags).toEqual(["rain"]);
  }).pipe(
    Effect.provide(vaultFor(Layer.merge(workingTranscriber, echoingClassifier)))
  )
);

it.live(
  "leaves notes captured, not failed, when no transcriber is configured",
  () =>
    Effect.gen(function* noTranscriber() {
      const { note } = yield* capture;
      yield* Effect.sleep("200 millis");
      const later = yield* getNote.handler({ noteId: note.id });

      expect(later.state).toBe("captured");
    }).pipe(
      Effect.provide(
        vaultFor(
          Layer.merge(Transcriber.disabledLayer, Classifier.disabledLayer)
        )
      )
    )
);

it.live("deletes a note and its recording after approval", () =>
  Effect.gen(function* deletion() {
    const { note } = yield* capture;
    yield* untilSettled(note.id);

    const denied = yield* deleteNote
      .handler({ noteId: note.id })
      .pipe(Effect.provide(Approval.denyAll), Effect.flip);

    const deleted = yield* deleteNote
      .handler({ noteId: note.id })
      .pipe(Effect.provide(Approval.allowAll));

    const repeated = yield* deleteNote
      .handler({ noteId: note.id })
      .pipe(Effect.provide(Approval.allowAll));

    const missing = yield* getNote
      .handler({ noteId: note.id })
      .pipe(Effect.flip);

    const recording = yield* getNoteAudio
      .handler({ noteId: note.id })
      .pipe(Effect.flip);

    const archived = yield* AudioArchive.use((archive) =>
      archive.get(workspace, `audio/${note.id}.wav`)
    ).pipe(Effect.flip);

    expect(denied._tag).toBe("ApprovalDenied");
    expect(deleted).toEqual({ deleted: true });
    expect(repeated).toEqual({ deleted: false });
    expect(missing._tag).toBe("NoteNotFound");
    expect(recording._tag).toBe("NoteNotFound");
    expect(archived._tag).toBe("ArchiveUnavailable");
  }).pipe(
    Effect.provide(
      vaultFor(
        Layer.merge(workingTranscriber, workingClassifier),
        workingSummarizer
      )
    )
  )
);

const recoveredTranscriber = Layer.effect(
  Transcriber,
  Effect.gen(function* makeRecoveringTranscriber() {
    const calls = yield* Ref.make(0);

    return Transcriber.of({
      enabled: true,
      transcribe: () =>
        Ref.updateAndGet(calls, (value) => value + 1).pipe(
          Effect.map((attempt) => ({
            language: "en",
            model: "updated-stt",
            text: attempt === 1 ? "" : "Recovered spoken note",
          }))
        ),
    });
  })
);

it.live(
  "reprocesses the original audio without creating or changing the capture",
  () =>
    Effect.gen(function* reprocessesCapture() {
      const { note } = yield* capture;
      const before = yield* untilSettled(note.id);
      expect(before.transcript).toBe("");

      const result = yield* reprocessNote
        .handler({ noteId: note.id })
        .pipe(Effect.provide(Approval.allowAll));

      expect(result.state).toBe("ready");
      expect(result.transcript).toBe("Recovered spoken note");
      expect(result.id).toBe(before.id);
      expect(result.sha256).toBe(before.sha256);
      expect(result.idempotencyKey).toBe(before.idempotencyKey);
      expect(result.recordedAt).toBe(before.recordedAt);
      expect(result.receivedAt).toBe(before.receivedAt);
      expect(
        Uint8Array.from(yield* getNoteAudio.handler({ noteId: note.id }))
      ).toEqual(wav);
      const vault = yield* Vault;
      expect(
        (yield* vault.listNotes(workspace, 10, Option.none(), Option.none()))
          .notes
      ).toHaveLength(1);
    }).pipe(
      Effect.provide(
        vaultFor(Layer.merge(recoveredTranscriber, Classifier.disabledLayer))
      )
    )
);

const spellingTranscriber = Layer.succeed(Transcriber, {
  enabled: true,
  transcribe: (_audio, _contentType, dictionary) =>
    Effect.succeed({
      language: "pl",
      model: "spelling-stt",
      text: dictionary.includes("Ignaś")
        ? "Ignaś planted tomatoes"
        : "Ignasz planted tomatoes",
    }),
});

it.live(
  "asks the transcriber for the dictionary's spellings, including when reprocessing",
  () =>
    Effect.gen(function* spellsFromDictionary() {
      const { note } = yield* capture;
      const before = yield* untilSettled(note.id);
      expect(before.transcript).toBe("Ignasz planted tomatoes");

      yield* setDictionary.handler({ terms: ["Ignaś", "Pilarczyk"] });

      const after = yield* reprocessNote
        .handler({ noteId: note.id })
        .pipe(Effect.provide(Approval.allowAll));

      expect(after.transcript).toBe("Ignaś planted tomatoes");
    }).pipe(
      Effect.provide(
        vaultFor(Layer.merge(spellingTranscriber, Classifier.disabledLayer))
      )
    )
);

it.live("requires explicit approval before replacing derivations", () =>
  Effect.gen(function* refusesReprocessing() {
    const { note } = yield* capture;
    const before = yield* untilSettled(note.id);

    const failure = yield* reprocessNote
      .handler({ noteId: note.id })
      .pipe(Effect.provide(Approval.denyAll), Effect.flip);

    expect(failure._tag).toBe("ApprovalDenied");
    expect(yield* getNote.handler({ noteId: note.id })).toEqual(before);
  }).pipe(
    Effect.provide(
      vaultFor(Layer.merge(workingTranscriber, Classifier.disabledLayer))
    )
  )
);

it.live("does not restart a note whose processing is already active", () =>
  Effect.gen(function* refusesActiveNote() {
    const { note } = yield* capture;
    const vault = yield* Vault;
    yield* vault.recordState(workspace, note.id, {
      at: 1_760_000_000_001,
      attempt: 0,
      failure: null,
      state: "transcribing",
    });

    const failure = yield* reprocessNote.handler({ noteId: note.id }).pipe(
      Effect.provideService(Transcriber, {
        enabled: true,
        transcribe: () => Effect.die("must not call provider"),
      }),
      Effect.provide(Approval.allowAll),
      Effect.flip
    );

    expect(failure._tag).toBe("ProcessingFailed");
    expect((yield* getNote.handler({ noteId: note.id })).state).toBe(
      "transcribing"
    );
  }).pipe(
    Effect.provide(
      vaultFor(Layer.merge(Transcriber.disabledLayer, Classifier.disabledLayer))
    )
  )
);

const misheard = "Ignasz zapytał, kto jest jego mamusia. Nie pamiętał bezry.";

const misheardTranscriber = Layer.succeed(Transcriber, {
  enabled: true,
  transcribe: () =>
    Effect.succeed({ language: "pl", model: "fake-stt", text: misheard }),
});

const fixingCorrector = (fix: (text: string) => string) =>
  Layer.succeed(Corrector, {
    correct: (text) => Effect.succeed({ model: "fake-fixer", text: fix(text) }),
    model: "fake-fixer",
  });

const fixesNames = fixingCorrector((text) =>
  text.replace("Ignasz", "Ignaś").replace("bezry", "Ezry")
);

const correctingVault = (corrector: Layer.Layer<Corrector>) =>
  vaultFor(
    Layer.merge(misheardTranscriber, Classifier.disabledLayer),
    Summarizer.disabledLayer,
    corrector
  );

it.live(
  "corrects dictionary words after transcription, in the form the sentence needs",
  () =>
    Effect.gen(function* corrects() {
      yield* setDictionary.handler({ terms: ["Ignaś", "Ezra"] });
      const { note } = yield* capture;
      const settled = yield* untilSettled(note.id);

      expect(settled.state).toBe("ready");
      expect(settled.transcript).toBe(
        "Ignaś zapytał, kto jest jego mamusia. Nie pamiętał Ezry."
      );
      expect(
        (yield* searchNotes.handler({ limit: 10, query: "Ezry" })).notes
      ).toHaveLength(1);
    }).pipe(Effect.provide(correctingVault(fixesNames)))
);

it.live(
  "keeps the transcript when a correction changes more than dictionary words",
  () =>
    Effect.gen(function* rejects() {
      yield* setDictionary.handler({ terms: ["Ignaś", "Ezra"] });
      const { note } = yield* capture;

      expect((yield* untilSettled(note.id)).transcript).toBe(misheard);
    }).pipe(
      Effect.provide(
        correctingVault(
          fixingCorrector((text) =>
            text.replace("Ignasz", "Ignaś").replace("mamusia.", "mamusią.")
          )
        )
      )
    )
);

it.live("does not correct while the setting is off", () =>
  Effect.gen(function* off() {
    yield* setDictionary.handler({ terms: ["Ignaś", "Ezra"] });
    yield* setWorkspaceSettings.handler({ correctTranscripts: false });
    const { note } = yield* capture;

    expect((yield* untilSettled(note.id)).transcript).toBe(misheard);
  }).pipe(Effect.provide(correctingVault(fixesNames)))
);

it.live("never asks the corrector without a dictionary", () =>
  Effect.gen(function* noDictionary() {
    const { note } = yield* capture;

    expect((yield* untilSettled(note.id)).state).toBe("ready");
  }).pipe(
    Effect.provide(
      correctingVault(
        Layer.succeed(Corrector, {
          correct: () => Effect.die("must not call the corrector"),
          model: "fake-fixer",
        })
      )
    )
  )
);

it.live("finishes the note with the raw transcript when correction fails", () =>
  Effect.gen(function* failingCorrector() {
    yield* setDictionary.handler({ terms: ["Ignaś"] });
    const { note } = yield* capture;
    const settled = yield* untilSettled(note.id);

    expect(settled.state).toBe("ready");
    expect(settled.transcript).toBe(misheard);
  }).pipe(
    Effect.provide(
      correctingVault(
        Layer.succeed(Corrector, {
          correct: () =>
            Effect.fail(new CorrectionFailed({ reason: "model overloaded" })),
          model: "fake-fixer",
        })
      )
    )
  )
);

it.live(
  "keeps a person's correction through a re-transcription and offers the new text beside it",
  () =>
    Effect.gen(function* keepsEdit() {
      const { note } = yield* capture;
      yield* untilSettled(note.id);

      const edited = yield* editTranscript.handler({
        noteId: note.id,
        text: "Ignaś zapytał, kto jest jego mamą. Nie pamiętał Ezry.",
      });

      expect(edited.newTranscript).toBeNull();

      yield* Effect.sleep("5 millis");
      yield* setDictionary.handler({ terms: ["Ignaś", "Ezra"] });

      const after = yield* reprocessNote
        .handler({ noteId: note.id })
        .pipe(Effect.provide(Approval.allowAll));

      expect(after.transcript).toBe(edited.transcript);
      expect(after.newTranscript).toBe(
        "Ignaś zapytał, kto jest jego mamusia. Nie pamiętał Ezry."
      );

      const reverted = yield* discardTranscriptEdit.handler({
        noteId: note.id,
      });

      expect(reverted.transcript).toBe(after.newTranscript);
      expect(reverted.newTranscript).toBeNull();
    }).pipe(Effect.provide(correctingVault(fixesNames)))
);
