import { invitationApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { MurmurInvitations } from "../services/murmur-invitations.js";

export class ResetPassword extends UiHttpApi.CommandService<ResetPassword>()(
  "murmur-invitations/reset-password",
  {
    api: invitationApi.api,
    client: MurmurInvitations,
    endpoint: "resetPassword",
    group: "capabilities",
  }
) {}
