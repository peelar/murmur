import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { ProxyOptions } from "vite";

const remote = process.env.MURMUR_WEB_URL ?? "";

const browserProxy: ProxyOptions =
  remote === ""
    ? {
        changeOrigin: false,
        headers: { "tailscale-user-login": "dev@localhost" },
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
      "/browser": browserProxy,
    },
  },
});
