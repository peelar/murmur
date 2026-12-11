import { invitationApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { SessionTag } from "../../domain/session.js";
import { MurmurInvitations } from "../services/murmur-invitations.js";

export class ResetPassword extends UiHttpApi.CommandService<ResetPassword>()(
  "murmur-invitations/reset-password",
  {
    api: invitationApi.api,
    client: MurmurInvitations,
    endpoint: "resetPassword",
    group: "capabilities",
    invalidates: () => [SessionTag],
  }
) {}
