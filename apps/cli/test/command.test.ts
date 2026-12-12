import { describe, expect, it } from "@effect/vitest";

import { rootCommand } from "../src/command.js";
import {
  adminHttp,
  browserHttp,
  commandCapabilities,
  http,
  invitationHttp,
  tools,
} from "../src/surfaces.js";

describe("command registration", () => {
  it("registers every capability by its name", () => {
    const names = rootCommand.subcommands.flatMap((group) =>
      group.commands.map((command) => command.name)
    );

    for (const capability of commandCapabilities) {
      expect(names).toContain(capability.contract.name);
    }

    expect(
      rootCommand.subcommands.flatMap((group) => group.commands)
    ).toHaveLength(commandCapabilities.length + 3);
  });

  it("keeps the vault export on the command line: no REST route, browser route, or MCP tool", () => {
    const routes = [
      http.openApi(),
      browserHttp.openApi(),
      adminHttp.openApi(),
      invitationHttp.openApi(),
    ].flatMap((document) => Object.keys(document.paths));

    const toolNames = Object.keys(tools.toolkit.tools);

    expect(routes).toContain("/listNotes");
    expect(routes).toContain("/browser/listNotes");
    expect(routes.filter((route) => /export/iu.test(route))).toEqual([]);
    expect(toolNames).toContain("listNotes");
    expect(toolNames.filter((name) => /export/iu.test(name))).toEqual([]);
    expect(
      commandCapabilities.find(
        (capability) => capability.contract.name === "exportVault"
      )?.contract.needsApproval
    ).toBe(true);
  });
});
