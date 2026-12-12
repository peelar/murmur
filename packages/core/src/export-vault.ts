import { implement } from "@fonoteka/capability/implement";
import { Effect, FileSystem, Option, Path, Result, Schema } from "effect";

import { AudioArchive } from "./audio-archive.js";
import { exportVaultContract } from "./contracts.js";
import { ExportFailed } from "./export-failed.js";
import { exportFileNames } from "./export-file-name.js";
import { frontMatterStart, noteMarkdown } from "./export-markdown.js";
import type { AudioContentType, Note, NoteCursor, NoteId } from "./note.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace, noteReader } from "./workspace.js";

type ExportVaultInput = typeof exportVaultContract.input.Type;

export const EXPORT_PAGE_SIZE = 100;

export const MAX_LISTED_SKIPS = 100;

export const EXPORT_INDEX_DIRECTORY = ".fonoteka-export";

export const FORMER_EXPORT_INDEX_DIRECTORY = ".murmur-export";

const audioExtension: Record<AudioContentType, string> = {
  "audio/wav": "wav",
};

const StemSchema = Schema.String.check(Schema.isPattern(/^[^/\\\n]+$/u));

interface SkippedNote {
  readonly noteId: NoteId;
  readonly reason: string;
}

const failed =
  (operation: string, target: string) =>
  (cause: { readonly message: string }) =>
    new ExportFailed({ operation, path: target, reason: cause.message });

const runExportVault = Effect.fn("exportVault")(function* exportVault({
  directory,
  excludePrivate,
}: ExportVaultInput) {
  const caller = yield* CurrentWorkspace;
  const vault = yield* Vault;
  const archive = yield* AudioArchive;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = path.resolve(directory);
  const index = path.join(root, EXPORT_INDEX_DIRECTORY);

  const makeDirectory = (target: string) =>
    fileSystem
      .makeDirectory(target, { recursive: true })
      .pipe(Effect.mapError(failed("create the directory", target)));

  const exists = (target: string) =>
    fileSystem.exists(target).pipe(Effect.mapError(failed("look for", target)));

  const remove = (target: string) =>
    fileSystem
      .remove(target, { force: true })
      .pipe(Effect.mapError(failed("remove the renamed file", target)));

  const write = Effect.fn("exportVault.write")(function* write(
    target: string,
    bytes: Uint8Array
  ) {
    const staging = `${target}.partial`;

    yield* fileSystem
      .writeFile(staging, bytes)
      .pipe(Effect.mapError(failed("write", staging)));
    yield* fileSystem
      .rename(staging, target)
      .pipe(Effect.mapError(failed("finish writing", target)));
  });

  const previousStem = Effect.fn("exportVault.previousStem")(
    function* previousStem(noteId: NoteId) {
      const marker = path.join(index, noteId);

      if (!(yield* exists(marker))) {
        return Option.none<string>();
      }

      const stem = yield* fileSystem
        .readFileString(marker)
        .pipe(Effect.mapError(failed("read", marker)));

      return Schema.decodeOption(StemSchema)(stem.trim());
    }
  );

  const canUse = Effect.fn("exportVault.canUse")(function* canUse(
    folder: string,
    stem: string,
    extension: string,
    noteId: NoteId
  ) {
    const document = path.join(folder, `${stem}.md`);

    if (yield* exists(document)) {
      const written = yield* fileSystem
        .readFileString(document)
        .pipe(Effect.mapError(failed("read", document)));

      return written.startsWith(frontMatterStart(noteId));
    }

    return !(yield* exists(path.join(folder, `${stem}.${extension}`)));
  });

  const exportNote = Effect.fn("exportVault.note")(function* exportNote(
    note: Note,
    audio: Uint8Array
  ) {
    const names = exportFileNames(note);
    const folder = path.join(root, names.folder);
    const extension = audioExtension[note.contentType];
    const previous = yield* previousStem(note.id);
    const [first, second, last] = names.stems;
    let stem = last;

    for (const candidate of [first, second]) {
      if (
        Option.contains(previous, candidate) ||
        (yield* canUse(folder, candidate, extension, note.id))
      ) {
        stem = candidate;
        break;
      }
    }

    if (Option.isSome(previous) && previous.value !== stem) {
      yield* remove(path.join(folder, `${previous.value}.md`));
      yield* remove(path.join(folder, `${previous.value}.${extension}`));
    }

    const provenance = yield* vault.findProvenance(caller.id, note.id);
    const audioFile = `${stem}.${extension}`;

    const markdown = noteMarkdown({
      audioFile,
      note,
      provenance: Option.getOrElse(provenance, () => ({
        classificationModel: null,
        correctionModel: null,
        editedAt: null,
        language: null,
        transcriptModel: null,
      })),
    });

    yield* makeDirectory(folder);
    yield* write(path.join(index, note.id), new TextEncoder().encode(stem));
    yield* write(path.join(folder, audioFile), audio);
    yield* write(
      path.join(folder, `${stem}.md`),
      new TextEncoder().encode(markdown)
    );
  });

  const readAudio = Effect.fn("exportVault.readAudio")(function* readAudio(
    note: Note
  ) {
    const audioKey = yield* vault.findAudioKey(caller.id, note.id);

    if (Option.isNone(audioKey)) {
      return Result.fail("It was deleted while the export ran.");
    }

    return yield* archive.get(caller.id, audioKey.value).pipe(
      Effect.match({
        onFailure: (cause) =>
          Result.fail(`Its recording could not be read. ${cause.message}`),
        onSuccess: (bytes) => Result.succeed(bytes),
      })
    );
  });

  const formerIndex = path.join(root, FORMER_EXPORT_INDEX_DIRECTORY);

  if ((yield* exists(formerIndex)) && !(yield* exists(index))) {
    yield* fileSystem
      .rename(formerIndex, index)
      .pipe(Effect.mapError(failed("rename", formerIndex)));
  }

  yield* makeDirectory(index);

  const skippedNotes: SkippedNote[] = [];
  let exported = 0;
  let privateLeftOut = 0;
  let skipped = 0;
  let after = Option.none<NoteCursor>();
  let reading = true;

  const skip = (noteId: NoteId, reason: string) => {
    skipped += 1;

    if (skippedNotes.length < MAX_LISTED_SKIPS) {
      skippedNotes.push({ noteId, reason });
    }
  };

  while (reading) {
    const page = yield* vault.listNotes(
      caller.id,
      EXPORT_PAGE_SIZE,
      after,
      noteReader(caller)
    );

    for (const note of page.notes) {
      if (excludePrivate && note.visibility === "private") {
        privateLeftOut += 1;
      } else {
        const audio = yield* readAudio(note);

        if (Result.isFailure(audio)) {
          skip(note.id, audio.failure);
        } else {
          yield* exportNote(note, audio.success);
          exported += 1;
        }
      }
    }

    yield* Effect.logInfo(
      `exportVault: ${exported} notes written to ${root} so far`
    );

    after = Option.fromNullishOr(page.next);
    reading = page.next !== null;
  }

  return {
    directory: root,
    exported,
    privateLeftOut,
    skipped,
    skippedNotes,
  };
});

export const exportVault = implement(exportVaultContract, runExportVault);
