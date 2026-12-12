import { invitationApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { FonotekaInvitations } from "../services/fonoteka-invitations.js";

export class AcceptInvitation extends UiHttpApi.CommandService<AcceptInvitation>()(
  "fonoteka-invitations/accept-invitation",
  {
    api: invitationApi.api,
    client: FonotekaInvitations,
    endpoint: "acceptInvitation",
    group: "capabilities",
  }
) {}
