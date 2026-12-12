// @effect-diagnostics-next-line nodeBuiltinImport:off -- Vite loads this config in Node at build time, outside any Effect runtime.
import { createHash } from "node:crypto";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Vite loads this config in Node at build time, outside any Effect runtime.
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";
import type { Plugin, ProxyOptions } from "vite";

const remote = process.env.FONOTEKA_WEB_URL ?? process.env.MURMUR_WEB_URL ?? "";

const serverProxy: ProxyOptions =
  remote === ""
    ? {
        changeOrigin: false,
        target: "http://127.0.0.1:3000",
      }
    : {
        changeOrigin: true,
        headers: { origin: new URL(remote).origin },
        target: remote,
      };

const SERVICE_WORKER = "sw.js";

const serviceWorker = (): Plugin => ({
  apply: "build",
  buildStart() {
    this.emitFile({
      fileName: SERVICE_WORKER,
      id: fileURLToPath(
        new URL("src/worker/service-worker.ts", import.meta.url)
      ),
      type: "chunk",
    });
  },
  enforce: "post",
  generateBundle(_options, bundle) {
    const worker = bundle[SERVICE_WORKER];

    if (worker?.type !== "chunk") {
      throw new Error(
        `The build did not emit ${SERVICE_WORKER}; check the serviceWorker plugin in apps/web/vite.config.ts.`
      );
    }

    const built = Object.keys(bundle).filter(
      (file) => file !== SERVICE_WORKER && !file.endsWith(".map")
    );

    const files = [
      ...readdirSync(fileURLToPath(new URL("public", import.meta.url))),
      ...built,
    ];

    const precache = files
      .map((file) => (file === "index.html" ? "/" : `/${file}`))
      .toSorted();

    const version = createHash("sha256")
      .update(precache.join("\n"))
      .digest("hex")
      .slice(0, 12);

    worker.code = worker.code
      .replaceAll("FONOTEKA_CACHE", JSON.stringify(`fonoteka-${version}`))
      .replaceAll("FONOTEKA_PRECACHE", JSON.stringify(precache));
  },
  name: "fonoteka:service-worker",
});

export default defineConfig({
  build: {
    assetsInlineLimit: 0,
    outDir: "dist",
  },
  plugins: [serviceWorker()],
  server: {
    proxy: {
      "/api/auth": serverProxy,
      "/browser": serverProxy,
    },
  },
});
