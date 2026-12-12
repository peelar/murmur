import { invitationApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { MurmurInvitations } from "../services/murmur-invitations.js";

export class DescribeInvitation extends UiHttpApi.QueryService<DescribeInvitation>()(
  "murmur-invitations/describe-invitation",
  {
    api: invitationApi.api,
    client: MurmurInvitations,
    endpoint: "describeInvitation",
    group: "capabilities",
    staleTime: "Infinity",
  }
) {}
