import { adminApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { PeopleTag } from "../../domain/person.js";
import { MurmurAdmin } from "../services/murmur-admin.js";

export class ListPeople extends UiHttpApi.QueryService<ListPeople>()(
  "murmur-admin/list-people",
  {
    api: adminApi.api,
    client: MurmurAdmin,
    endpoint: "listPeople",
    group: "capabilities",
    staleTime: "1 minute",
    tags: [PeopleTag],
  }
) {}
