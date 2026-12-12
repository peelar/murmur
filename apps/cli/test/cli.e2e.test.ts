// @effect-diagnostics nodeBuiltinImport:off asyncFunction:off newPromise:off globalTimers:off -- Black-box tests of the built binary: they spawn dist/cli.js as a child process and assert on stdout, stderr, and exit codes. Node built-ins and a Promise-based stdio conversation are the right tools at that boundary, so the Effect-native diagnostics are off here.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

const cliDir = path.resolve(import.meta.dirname, "..");

const repoRoot = path.resolve(cliDir, "../..");

const cliPath = path.join(cliDir, "dist", "cli.js");

const dataDirectory = mkdtempSync(path.join(tmpdir(), "fonoteka-e2e-"));

const cliEnvironment = { ...process.env, FONOTEKA_DATA_DIR: dataDirectory };

const decodeOpenApi = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      paths: Schema.Record(
        Schema.String,
        Schema.Record(Schema.String, Schema.Unknown)
      ),
    })
  )
);

const decodeNotesPage = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ notes: Schema.Array(Schema.Unknown) }))
);

const JsonRpcResponse = Schema.Struct({
  error: Schema.optional(Schema.Unknown),
  id: Schema.optional(Schema.Number),
  result: Schema.optional(Schema.Unknown),
});

const decodeJsonRpcResponse = Schema.decodeUnknownSync(
  Schema.fromJsonString(JsonRpcResponse)
);

const decodeToolsList = Schema.decodeUnknownSync(
  Schema.Struct({
    tools: Schema.Array(
      Schema.Struct({
        annotations: Schema.optional(
          Schema.Struct({ readOnlyHint: Schema.optional(Schema.Boolean) })
        ),
        name: Schema.String,
      })
    ),
  })
);

const runCli = (
  arguments_: readonly string[],
  overrides: Readonly<Record<string, string>> = {}
) =>
  spawnSync(process.execPath, [cliPath, ...arguments_], {
    cwd: repoRoot,
    encoding: "utf-8",
    env: { ...cliEnvironment, ...overrides },
  });

const mcpConversation = async (
  messages: readonly object[]
): Promise<(typeof JsonRpcResponse.Type)[]> =>
  // oxlint-disable-next-line promise/avoid-new -- A child process conversation has no library Promise to return.
  await new Promise<(typeof JsonRpcResponse.Type)[]>((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath, "mcp"], {
      cwd: repoRoot,
      env: cliEnvironment,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const responses: (typeof JsonRpcResponse.Type)[] = [];
    const wanted = messages.filter((message) => "id" in message).length;
    let buffer = "";

    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`mcp timed out with stdout: ${buffer}`));
    }, 15_000);

    child.stdout.setEncoding("utf-8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (line.trim() === "") {
          continue;
        }

        const message = decodeJsonRpcResponse(line);

        if (message.id !== undefined) {
          responses.push(message);
        }
      }

      if (responses.length >= wanted) {
        clearTimeout(timer);
        child.kill();
        resolve(responses);
      }
    });
    child.on("error", reject);

    for (const message of messages) {
      child.stdin.write(`${JSON.stringify(message)}\n`);
    }
  });

describe("built CLI", () => {
  it("prints help and exits cleanly", () => {
    const result = runCli(["--help"]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("USAGE");

    for (const name of [
      "captureNote",
      "getNote",
      "listNotes",
      "openapi",
      "serve",
      "mcp",
    ]) {
      expect(result.stdout).toContain(name);
    }
  });

  it("lists an empty vault", () => {
    const result = runCli(["listNotes", "--limit", "5"]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('"notes": []');
  });

  it("keeps log lines off stdout so the JSON stays machine-readable", () => {
    const result = spawnSync(
      process.execPath,
      [cliPath, "--log-level", "all", "listNotes", "--limit", "5"],
      {
        cwd: repoRoot,
        encoding: "utf-8",
        env: {
          ...cliEnvironment,
          FONOTEKA_DATA_DIR: mkdtempSync(
            path.join(tmpdir(), "fonoteka-e2e-logs-")
          ),
        },
      }
    );

    expect(result.status).toBe(0);
    expect(decodeNotesPage(result.stdout).notes).toEqual([]);
    expect(result.stderr).toContain("Running migration");
  });

  it("opens the vault named by MURMUR_DATA_DIR on a server not yet renamed", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "fonoteka-e2e-former-"));
    const { FONOTEKA_DATA_DIR: _renamed, ...environment } = cliEnvironment;

    const result = spawnSync(
      process.execPath,
      [cliPath, "listNotes", "--limit", "5"],
      {
        cwd: repoRoot,
        encoding: "utf-8",
        env: { ...environment, MURMUR_DATA_DIR: directory },
      }
    );

    expect(result.status).toBe(0);
    expect(existsSync(path.join(directory, "workspaces"))).toBe(true);
  });

  it("prints an OpenAPI document with one path per capability", () => {
    const result = runCli(["openapi"]);

    expect(result.status).toBe(0);
    const document = decodeOpenApi(result.stdout);
    expect(document.paths["/notes"]?.post).toBeDefined();
    expect(document.paths["/notes/{noteId}"]?.get).toBeDefined();
    expect(document.paths["/notes/{noteId}"]?.delete).toBeUndefined();
    expect(document.paths["/taxonomy"]?.put).toBeUndefined();
  });
});

describe("built vault export", () => {
  it("tells the operator that private notes are included", () => {
    const result = runCli(["exportVault", "--help"]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Private notes are included");
    expect(result.stdout).toContain("--excludePrivate");
  });

  it("writes nothing without approval, and exports with --yes", () => {
    const target = path.join(
      mkdtempSync(path.join(tmpdir(), "fonoteka-e2e-export-")),
      "export"
    );

    const refused = runCli(["exportVault", target]);

    expect(refused.status).not.toBe(0);
    expect(`${refused.stdout}${refused.stderr}`).toContain(
      "Use --yes for explicit approval"
    );
    expect(existsSync(target)).toBe(false);

    const approved = runCli(["exportVault", target, "--yes"]);

    expect(approved.status).toBe(0);
    expect(approved.stdout).toContain(`Exported 0 notes to ${target}`);
    expect(existsSync(target)).toBe(true);
  });

  it("is not a REST route or an MCP tool", async () => {
    const document = decodeOpenApi(runCli(["openapi"]).stdout);

    const responses = await mcpConversation([
      {
        id: 1,
        jsonrpc: "2.0",
        method: "initialize",
        params: {
          capabilities: {},
          clientInfo: { name: "e2e", version: "0.0.0" },
          protocolVersion: "2025-06-18",
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { id: 2, jsonrpc: "2.0", method: "tools/list", params: {} },
    ]);

    const listing = decodeToolsList(
      responses.find((response) => response.id === 2)?.result
    );

    expect(Object.keys(document.paths)).toContain("/listNotes");
    expect(
      Object.keys(document.paths).filter((route) => /export/iu.test(route))
    ).toEqual([]);
    expect(listing.tools.map((tool) => tool.name)).toContain("listNotes");
    expect(listing.tools.filter((tool) => /export/iu.test(tool.name))).toEqual(
      []
    );
  });
});

describe("built MCP server", () => {
  it("lists the capabilities as tools over stdio", async () => {
    const responses = await mcpConversation([
      {
        id: 1,
        jsonrpc: "2.0",
        method: "initialize",
        params: {
          capabilities: {},
          clientInfo: { name: "e2e", version: "0.0.0" },
          protocolVersion: "2025-06-18",
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { id: 2, jsonrpc: "2.0", method: "tools/list", params: {} },
    ]);

    const listing = responses.find((response) => response.id === 2);
    expect(listing?.error).toBeUndefined();
    const result = decodeToolsList(listing?.result);

    const tool = result.tools.find(
      (candidate) => candidate.name === "listNotes"
    );

    expect(tool).toBeDefined();
    expect(tool?.annotations?.readOnlyHint).toBe(true);
  });
});
