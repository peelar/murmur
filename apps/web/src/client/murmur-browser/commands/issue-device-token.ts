import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DevicesTag } from "../../domain/device.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class IssueDeviceToken extends UiHttpApi.CommandService<IssueDeviceToken>()(
  "murmur-browser/issue-device-token",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "issueDeviceToken",
    group: "capabilities",
    invalidates: () => [DevicesTag],
  }
) {}
