import { implement } from "@fonoteka/capability/implement";
import { Effect } from "effect";

import {
  getWorkspaceSettingsContract,
  setWorkspaceSettingsContract,
} from "./contracts.js";
import { Corrector } from "./corrector.js";
import { Vault } from "./vault.js";
import type { WorkspaceSettings } from "./workspace-settings.js";
import { CurrentWorkspace } from "./workspace.js";

const view = (settings: WorkspaceSettings) =>
  Corrector.use((corrector) =>
    Effect.succeed({ ...settings, correctorModel: corrector.model })
  );

const runGetWorkspaceSettings = Effect.fn("getWorkspaceSettings")(
  function* getWorkspaceSettings() {
    const { id: workspace } = yield* CurrentWorkspace;
    const vault = yield* Vault;

    return yield* view(yield* vault.getSettings(workspace));
  }
);

const runSetWorkspaceSettings = Effect.fn("setWorkspaceSettings")(
  function* setWorkspaceSettings(settings: WorkspaceSettings) {
    const { id: workspace } = yield* CurrentWorkspace;
    const vault = yield* Vault;

    return yield* view(yield* vault.setSettings(workspace, settings));
  }
);

export const getWorkspaceSettings = implement(
  getWorkspaceSettingsContract,
  runGetWorkspaceSettings
);

export const setWorkspaceSettings = implement(
  setWorkspaceSettingsContract,
  runSetWorkspaceSettings
);
