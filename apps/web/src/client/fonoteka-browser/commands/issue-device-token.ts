import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DevicesTag } from "../../domain/device.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class IssueDeviceToken extends UiHttpApi.CommandService<IssueDeviceToken>()(
  "fonoteka-browser/issue-device-token",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "issueDeviceToken",
    group: "capabilities",
    invalidates: () => [DevicesTag],
  }
) {}
