import { toCommand } from "@murmur/capability";
import { CurrentWorkspace, NoteProcessor } from "@murmur/core";
import { Console, Effect, Layer } from "effect";
import { Command, Flag } from "effect/cli";

import {
  commandCapabilities,
  http,
  LOOPBACK_HOST,
  mcpServer,
  webServer,
} from "./surfaces.js";
import { VERSION } from "./version.js";

export { VERSION } from "./version.js";

const capabilityCommands = commandCapabilities.map((capability) =>
  capability.contract.needsApproval
    ? toCommand(capability, { promptForApproval: true })
    : toCommand(capability)
);

const openapiCommand = Command.make("openapi", {}, () =>
  Console.log(JSON.stringify(http.openApi(), null, 2))
).pipe(Command.withDescription("Print the OpenAPI document for the REST API"));

const serveCommand = Command.make(
  "serve",
  {
    host: Flag.String("host").pipe(
      Flag.withDefault(LOOPBACK_HOST),
      Flag.withDescription(
        "Interface to bind. Every request needs a device token, so 0.0.0.0 is safe on a trusted network behind TLS"
      )
    ),
    port: Flag.Int("port").pipe(
      Flag.withDefault(3000),
      Flag.withDescription("TCP port to listen on")
    ),
  },
  ({ host, port }) =>
    Effect.gen(function* serve() {
      const { id: workspace } = yield* CurrentWorkspace;

      const resumed = yield* NoteProcessor.use((processor) =>
        processor.resume(workspace)
      ).pipe(Effect.orDie);

      yield* Console.error(
        `murmur: serving workspace ${workspace} on ${host}:${port}; resumed ${resumed} unfinished notes`
      );

      return yield* Layer.launch(webServer(port, host));
    })
).pipe(
  Command.withDescription(
    "Serve the REST API, /openapi.json, and /docs until interrupted"
  )
);

const mcpCommand = Command.make("mcp", {}, () =>
  Layer.launch(mcpServer).pipe(Effect.orDie)
).pipe(
  Command.withDescription("Serve the capabilities as an MCP server over stdio")
);

export const rootCommand = Command.make("murmur").pipe(
  Command.withDescription(
    "Headless voice-memo vault: CLI, REST, and MCP over one set of capabilities"
  ),
  Command.withSubcommands([
    ...capabilityCommands,
    openapiCommand,
    serveCommand,
    mcpCommand,
  ])
);

export const runCommand = Command.runWith(rootCommand, { version: VERSION });
