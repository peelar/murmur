import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DevicesTag } from "../../domain/device.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class RevokeDevice extends UiHttpApi.CommandService<RevokeDevice>()(
  "fonoteka-browser/revoke-device",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "revokeDevice",
    group: "capabilities",
    invalidates: () => [DevicesTag],
  }
) {}
