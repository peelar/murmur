import { adminApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { WorkspaceSettingsTag } from "../../domain/workspace-settings.js";
import { MurmurAdmin } from "../services/murmur-admin.js";

export class GetWorkspaceSettings extends UiHttpApi.QueryService<GetWorkspaceSettings>()(
  "murmur-admin/get-workspace-settings",
  {
    api: adminApi.api,
    client: MurmurAdmin,
    endpoint: "getWorkspaceSettings",
    group: "capabilities",
    staleTime: "1 minute",
    tags: [WorkspaceSettingsTag],
  }
) {}
