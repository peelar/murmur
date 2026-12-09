import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DevicesTag } from "../../domain/device.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class RevokeDevice extends UiHttpApi.CommandService<RevokeDevice>()(
  "murmur-browser/revoke-device",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "revokeDevice",
    group: "capabilities",
    invalidates: () => [DevicesTag],
  }
) {}
