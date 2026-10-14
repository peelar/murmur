// @effect-diagnostics-next-line nodeBuiltinImport:off -- The Node HTTP server is the one place where nothing in Effect wraps the built-in: `NodeHttpServer.layer` takes a `node:http` server factory.
import { createServer } from "node:http";

import { NodeHttpServer } from "@effect/platform-node";
import { toHttpApi, toToolkit } from "@murmur/capability";
import {
  authenticateBearer,
  CurrentWorkspace,
  noteCapabilities,
  UnauthenticatedResponse,
} from "@murmur/core";
import { Layer, Logger } from "effect";
import { McpServer } from "effect/ai";
import { HttpRouter } from "effect/http";
import type { HttpServerRequest } from "effect/http";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";

import { mcpProtocols } from "./mcp-protocols.js";
import { VERSION } from "./version.js";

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

export const tools = toToolkit(noteCapabilities);

export const routes = Layer.merge(
  HttpApiBuilder.layer(http.api, { openapiPath: "/openapi.json" }).pipe(
    Layer.provide(http.layer)
  ),
  HttpApiScalar.layer(http.api, { path: "/docs" })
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
