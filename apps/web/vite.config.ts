import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { ProxyOptions } from "vite";

const remote = process.env.MURMUR_WEB_URL ?? "";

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

export default defineConfig({
  build: {
    assetsInlineLimit: 0,
    outDir: "dist",
    rolldownOptions: {
      input: {
        index: fileURLToPath(new URL("index.html", import.meta.url)),
        legacy: fileURLToPath(new URL("legacy.html", import.meta.url)),
      },
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react",
              test: /node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?(?:react|react-dom|react-router|scheduler|cookie|set-cookie-parser)[\\/]/u,
            },
            {
              name: "base-ui",
              test: /node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?@(?:base-ui|floating-ui)[\\/]/u,
            },
          ],
        },
      },
    },
  },
  plugins: [react()],
  server: {
    proxy: {
      "/api/auth": serverProxy,
      "/browser": serverProxy,
    },
  },
});
