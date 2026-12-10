import { Effect, FileSystem, Path } from "effect";

const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".woff2", "font/woff2"],
]);

export interface WebAsset {
  readonly body: Uint8Array;
  readonly cacheControl: string;
  readonly contentType: string;
  readonly route: `/${string}`;
}

const IMMUTABLE = "public, max-age=31536000, immutable";

export const loadWebAssets = Effect.gen(function* loadWebAssets() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const index = yield* path.fromFileUrl(
    new URL(import.meta.resolve("@murmur/web/dist/index.html"))
  );

  const root = path.dirname(index);
  const directory = path.join(root, "assets");
  const files = yield* fs.readDirectory(directory);

  // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach takes an effectful callback as its second argument.
  const pages = yield* Effect.forEach(
    (yield* fs.readDirectory(root)).filter(
      (file) => path.extname(file) === ".html"
    ),
    (file) =>
      fs.readFile(path.join(root, file)).pipe(
        Effect.map((body): WebAsset => ({
          body,
          cacheControl: "no-store",
          contentType: "text/html; charset=utf-8",
          route: file === "index.html" ? "/" : `/${file}`,
        }))
      )
  );

  // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach takes an effectful callback as its second argument.
  const assets = yield* Effect.forEach(
    files.flatMap((file) => {
      const contentType = contentTypes.get(path.extname(file));

      return contentType === undefined ? [] : [{ contentType, file }];
    }),
    ({ contentType, file }) =>
      fs.readFile(path.join(directory, file)).pipe(
        Effect.map((body): WebAsset => ({
          body,
          cacheControl: IMMUTABLE,
          contentType,
          route: `/assets/${file}`,
        }))
      )
  );

  return [...pages, ...assets];
});
