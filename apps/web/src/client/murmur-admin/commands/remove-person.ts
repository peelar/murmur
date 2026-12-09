import { adminApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DevicesTag } from "../../domain/device.js";
import { PeopleTag } from "../../domain/person.js";
import { MurmurAdmin } from "../services/murmur-admin.js";

export class RemovePerson extends UiHttpApi.CommandService<RemovePerson>()(
  "murmur-admin/remove-person",
  {
    api: adminApi.api,
    client: MurmurAdmin,
    endpoint: "removePerson",
    group: "capabilities",
    invalidates: () => [PeopleTag, DevicesTag],
  }
) {}
