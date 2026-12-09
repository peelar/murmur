import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DevicesTag } from "../../domain/device.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class ListDevices extends UiHttpApi.QueryService<ListDevices>()(
  "murmur-browser/list-devices",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "listDevices",
    group: "capabilities",
    staleTime: "1 minute",
    tags: [DevicesTag],
  }
) {}
