import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DevicesTag } from "../../domain/device.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class ListDevices extends UiHttpApi.QueryService<ListDevices>()(
  "fonoteka-browser/list-devices",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "listDevices",
    group: "capabilities",
    staleTime: "1 minute",
    tags: [DevicesTag],
  }
) {}
