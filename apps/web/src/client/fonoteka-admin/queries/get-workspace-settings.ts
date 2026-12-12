import { adminApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { WorkspaceSettingsTag } from "../../domain/workspace-settings.js";
import { FonotekaAdmin } from "../services/fonoteka-admin.js";

export class GetWorkspaceSettings extends UiHttpApi.QueryService<GetWorkspaceSettings>()(
  "fonoteka-admin/get-workspace-settings",
  {
    api: adminApi.api,
    client: FonotekaAdmin,
    endpoint: "getWorkspaceSettings",
    group: "capabilities",
    staleTime: "1 minute",
    tags: [WorkspaceSettingsTag],
  }
) {}
