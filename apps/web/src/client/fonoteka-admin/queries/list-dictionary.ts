import { adminApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DictionaryTag } from "../../domain/dictionary.js";
import { FonotekaAdmin } from "../services/fonoteka-admin.js";

export class ListDictionary extends UiHttpApi.QueryService<ListDictionary>()(
  "fonoteka-admin/list-dictionary",
  {
    api: adminApi.api,
    client: FonotekaAdmin,
    endpoint: "listDictionary",
    group: "capabilities",
    staleTime: "1 minute",
    tags: [DictionaryTag],
  }
) {}
