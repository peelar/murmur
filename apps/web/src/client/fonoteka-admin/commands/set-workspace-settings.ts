import { adminApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { WorkspaceSettingsTag } from "../../domain/workspace-settings.js";
import { FonotekaAdmin } from "../services/fonoteka-admin.js";

export class SetWorkspaceSettings extends UiHttpApi.CommandService<SetWorkspaceSettings>()(
  "fonoteka-admin/set-workspace-settings",
  {
    api: adminApi.api,
    client: FonotekaAdmin,
    endpoint: "setWorkspaceSettings",
    group: "capabilities",
    invalidates: () => [WorkspaceSettingsTag],
  }
) {}
