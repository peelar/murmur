import { invitationApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { MurmurInvitations } from "../services/murmur-invitations.js";

export class AcceptInvitation extends UiHttpApi.CommandService<AcceptInvitation>()(
  "murmur-invitations/accept-invitation",
  {
    api: invitationApi.api,
    client: MurmurInvitations,
    endpoint: "acceptInvitation",
    group: "capabilities",
  }
) {}
