import { readFileSync, writeFileSync } from "node:fs";

import cli from "../apps/cli/package.json" with { type: "json" };
import manifest from "../package.json" with { type: "json" };

const root = new URL("../", import.meta.url);

const packagePath = new URL("package.json", root);

const versionPath = new URL("apps/cli/src/version.ts", root);

const source = `export const VERSION = "${cli.version}";\n`;

const check = process.argv.includes("--check");

if (check) {
  if (
    manifest.version !== cli.version ||
    readFileSync(versionPath, "utf-8") !== source
  ) {
    throw new Error(
      "Release versions differ. Run pnpm run version before tagging a release."
    );
  }
} else {
  manifest.version = cli.version;
  writeFileSync(packagePath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(versionPath, source);
}
