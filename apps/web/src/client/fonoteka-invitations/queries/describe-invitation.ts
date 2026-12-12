import { invitationApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { FonotekaInvitations } from "../services/fonoteka-invitations.js";

export class DescribeInvitation extends UiHttpApi.QueryService<DescribeInvitation>()(
  "fonoteka-invitations/describe-invitation",
  {
    api: invitationApi.api,
    client: FonotekaInvitations,
    endpoint: "describeInvitation",
    group: "capabilities",
    staleTime: "Infinity",
  }
) {}
