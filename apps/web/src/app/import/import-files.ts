import { Context, Effect, Layer } from "effect";

export class ImportFiles extends Context.Service<
  ImportFiles,
  {
    readonly drop: (id: number) => Effect.Effect<void>;
    readonly get: (id: number) => Effect.Effect<Blob | undefined>;
    readonly hold: (
      files: readonly File[]
    ) => Effect.Effect<readonly { readonly file: File; readonly id: number }[]>;
    readonly replace: (id: number, audio: Blob) => Effect.Effect<void>;
  }
>()("@fonoteka/web/import/ImportFiles") {
  static readonly layer = Layer.sync(ImportFiles, () => {
    const held = new Map<number, Blob>();
    let last = 0;

    return ImportFiles.of({
      drop: (id) =>
        Effect.sync(() => {
          held.delete(id);
        }),
      get: (id) => Effect.sync(() => held.get(id)),
      hold: (files) =>
        Effect.sync(() => {
          held.clear();

          return files.map((file) => {
            last += 1;
            held.set(last, file);

            return { file, id: last };
          });
        }),
      replace: (id, audio) =>
        Effect.sync(() => {
          held.set(id, audio);
        }),
    });
  });
}
