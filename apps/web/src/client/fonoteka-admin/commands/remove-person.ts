import { adminApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DevicesTag } from "../../domain/device.js";
import { PeopleTag } from "../../domain/person.js";
import { FonotekaAdmin } from "../services/fonoteka-admin.js";

export class RemovePerson extends UiHttpApi.CommandService<RemovePerson>()(
  "fonoteka-admin/remove-person",
  {
    api: adminApi.api,
    client: FonotekaAdmin,
    endpoint: "removePerson",
    group: "capabilities",
    invalidates: () => [PeopleTag, DevicesTag],
  }
) {}
