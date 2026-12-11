import { adminApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { WorkspaceSettingsTag } from "../../domain/workspace-settings.js";
import { MurmurAdmin } from "../services/murmur-admin.js";

export class SetWorkspaceSettings extends UiHttpApi.CommandService<SetWorkspaceSettings>()(
  "murmur-admin/set-workspace-settings",
  {
    api: adminApi.api,
    client: MurmurAdmin,
    endpoint: "setWorkspaceSettings",
    group: "capabilities",
    invalidates: () => [WorkspaceSettingsTag],
  }
) {}
