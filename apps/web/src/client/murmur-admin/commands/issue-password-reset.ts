import { adminApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { MurmurAdmin } from "../services/murmur-admin.js";

export class IssuePasswordReset extends UiHttpApi.CommandService<IssuePasswordReset>()(
  "murmur-admin/issue-password-reset",
  {
    api: adminApi.api,
    client: MurmurAdmin,
    endpoint: "issuePasswordReset",
    group: "capabilities",
  }
) {}
