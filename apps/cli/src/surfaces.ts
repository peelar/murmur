// @effect-diagnostics-next-line nodeBuiltinImport:off -- The Node HTTP server is the one place where nothing in Effect wraps the built-in: `NodeHttpServer.layer` takes a `node:http` server factory.
import { createServer } from "node:http";

import { NodeHttpServer } from "@effect/platform-node";
import { toHttpApi, toToolkit } from "@murmur/capability";
import {
  authenticateBearer,
  CurrentWorkspace,
  noteCapabilities,
  getNote,
  getNoteAudio,
  listNotes,
  searchNotes,
  UnauthenticatedResponse,
} from "@murmur/core";
import { Effect, Layer, Logger } from "effect";
import { McpServer } from "effect/ai";
import type { HttpServerRequest } from "effect/http";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";

import { authenticateBrowser, BrowserConfig } from "./browser-auth.js";
import { mcpProtocols } from "./mcp-protocols.js";
import { VERSION } from "./version.js";
import { loadWebAssets } from "./web-assets.js";

export { capabilities as commandCapabilities } from "@murmur/core";

export const deviceAuth = {
  failure: UnauthenticatedResponse,
  from: (request: HttpServerRequest.HttpServerRequest) =>
    authenticateBearer(request.headers.authorization),
  tag: CurrentWorkspace,
};

export const http = toHttpApi("Murmur", noteCapabilities, {
  provide: [deviceAuth],
});

export const browserHttp = toHttpApi(
  "MurmurBrowser",
  [getNote, getNoteAudio, listNotes, searchNotes],
  {
    prefix: "/browser",
    provide: [
      {
        failure: UnauthenticatedResponse,
        from: authenticateBrowser,
        tag: CurrentWorkspace,
      },
    ],
  }
);

export const tools = toToolkit(noteCapabilities);

const browserRoutes = Layer.unwrap(
  Effect.gen(function* browserRoutes() {
    const assets = yield* loadWebAssets;

    return HttpRouter.addAll(
      assets.map((asset) =>
        HttpRouter.route(
          "GET",
          asset.route,
          Effect.sync(() =>
            HttpServerResponse.text(asset.body, {
              contentType: asset.contentType,
              headers: {
                "cache-control": "no-store",
                "content-security-policy":
                  "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
                "permissions-policy": "microphone=(), camera=()",
                "referrer-policy": "no-referrer",
                "x-content-type-options": "nosniff",
              },
            })
          )
        )
      )
    );
  })
).pipe(Layer.provide(BrowserConfig.layer));

export const routes = Layer.mergeAll(
  HttpApiBuilder.layer(http.api, { openapiPath: "/openapi.json" }).pipe(
    Layer.provide(http.layer)
  ),
  HttpApiScalar.layer(http.api, { path: "/docs" }),
  browserRoutes,
  HttpApiBuilder.layer(browserHttp.api).pipe(
    Layer.provide(browserHttp.layer),
    Layer.provide(BrowserConfig.layer)
  )
);

export const LOOPBACK_HOST = "127.0.0.1";

export const serverLayer = (port: number, host: string = LOOPBACK_HOST) =>
  NodeHttpServer.layer(() => createServer(), { host, port });

export const webServer = (port: number, host: string = LOOPBACK_HOST) =>
  HttpRouter.serve(routes).pipe(Layer.provide(serverLayer(port, host)));

const stdio = McpServer.layerStdio({
  name: "murmur",
  protocols: mcpProtocols,
  version: VERSION,
});

export const mcpServer = McpServer.toolkit(tools.toolkit).pipe(
  Layer.provideMerge(tools.layer),
  Layer.provide(stdio),
  Layer.provide(Layer.succeed(Logger.LogToStderr, true))
);
