// @effect-diagnostics nodeBuiltinImport:off -- Release packaging validates filesystem links synchronously before archiving.
import {
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";

import { Schema } from "effect";

const [requested] = process.argv.slice(2);

if (requested === undefined || requested === "") {
  throw new Error("Pass the deployed CLI directory.");
}

const root = realpathSync(requested);

const manifest = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ name: Schema.String }))
)(readFileSync(path.join(root, "package.json"), "utf-8"));

if (manifest.name !== "@fonoteka/cli") {
  throw new Error("The release directory must contain @fonoteka/cli.");
}

const self = path.join(root, "node_modules/.pnpm/node_modules/@fonoteka/cli");

if (lstatSync(self, { throwIfNoEntry: false })?.isSymbolicLink() === true) {
  unlinkSync(self);
  symlinkSync(path.relative(path.dirname(self), root), self);
}

const checkLinks = (directory: string): void => {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      const target = path.relative(root, realpathSync(entryPath));

      if (
        target === ".." ||
        target.startsWith(`..${path.sep}`) ||
        path.isAbsolute(target)
      ) {
        throw new Error(
          `Release link escapes the package: ${path.relative(root, entryPath)}`
        );
      }
    } else if (entry.isDirectory()) {
      checkLinks(entryPath);
    }
  }
};

checkLinks(root);
