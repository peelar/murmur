import { adminApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { FonotekaAdmin } from "../services/fonoteka-admin.js";

export class InvitePerson extends UiHttpApi.CommandService<InvitePerson>()(
  "fonoteka-admin/invite-person",
  {
    api: adminApi.api,
    client: FonotekaAdmin,
    endpoint: "invitePerson",
    group: "capabilities",
  }
) {}
