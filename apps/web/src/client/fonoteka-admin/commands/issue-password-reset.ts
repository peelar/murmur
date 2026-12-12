import { adminApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { FonotekaAdmin } from "../services/fonoteka-admin.js";

export class IssuePasswordReset extends UiHttpApi.CommandService<IssuePasswordReset>()(
  "fonoteka-admin/issue-password-reset",
  {
    api: adminApi.api,
    client: FonotekaAdmin,
    endpoint: "issuePasswordReset",
    group: "capabilities",
  }
) {}
