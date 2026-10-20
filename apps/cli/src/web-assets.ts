import { Effect, FileSystem, Path } from "effect";

const assets = [
  {
    contentType: "text/javascript; charset=utf-8",
    file: "api.js",
    route: "/assets/api.js",
  },
  {
    contentType: "text/javascript; charset=utf-8",
    file: "recorder.js",
    route: "/assets/recorder.js",
  },
  {
    contentType: "text/javascript; charset=utf-8",
    file: "wav.js",
    route: "/assets/wav.js",
  },
  { contentType: "text/html; charset=utf-8", file: "index.html", route: "/" },
  {
    contentType: "text/css; charset=utf-8",
    file: "notes.css",
    route: "/assets/notes.css",
  },
  {
    contentType: "text/javascript; charset=utf-8",
    file: "notes.js",
    route: "/assets/notes.js",
  },
] as const;

export const loadWebAssets = Effect.gen(function* loadWebAssets() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach takes an effectful callback as its second argument.
  return yield* Effect.forEach(assets, (asset) =>
    Effect.gen(function* readAsset() {
      const filename = yield* path.fromFileUrl(
        new URL(`../dist/client/${asset.file}`, import.meta.url)
      );

      const body = yield* fs.readFileString(filename);

      return { ...asset, body };
    })
  );
});
