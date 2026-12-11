import { adminApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DictionaryTag } from "../../domain/dictionary.js";
import { MurmurAdmin } from "../services/murmur-admin.js";

export class ListDictionary extends UiHttpApi.QueryService<ListDictionary>()(
  "murmur-admin/list-dictionary",
  {
    api: adminApi.api,
    client: MurmurAdmin,
    endpoint: "listDictionary",
    group: "capabilities",
    staleTime: "1 minute",
    tags: [DictionaryTag],
  }
) {}
