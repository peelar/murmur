import { invitationApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { SessionTag } from "../../domain/session.js";
import { FonotekaInvitations } from "../services/fonoteka-invitations.js";

export class ResetPassword extends UiHttpApi.CommandService<ResetPassword>()(
  "fonoteka-invitations/reset-password",
  {
    api: invitationApi.api,
    client: FonotekaInvitations,
    endpoint: "resetPassword",
    group: "capabilities",
    invalidates: () => [SessionTag],
  }
) {}
