import { adminApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { PeopleTag } from "../../domain/person.js";
import { FonotekaAdmin } from "../services/fonoteka-admin.js";

export class ListPeople extends UiHttpApi.QueryService<ListPeople>()(
  "fonoteka-admin/list-people",
  {
    api: adminApi.api,
    client: FonotekaAdmin,
    endpoint: "listPeople",
    group: "capabilities",
    staleTime: "1 minute",
    tags: [PeopleTag],
  }
) {}
