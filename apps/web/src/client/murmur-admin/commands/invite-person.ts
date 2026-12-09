import { adminApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { MurmurAdmin } from "../services/murmur-admin.js";

export class InvitePerson extends UiHttpApi.CommandService<InvitePerson>()(
  "murmur-admin/invite-person",
  {
    api: adminApi.api,
    client: MurmurAdmin,
    endpoint: "invitePerson",
    group: "capabilities",
  }
) {}
