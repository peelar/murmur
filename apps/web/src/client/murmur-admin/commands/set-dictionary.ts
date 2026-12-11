import { adminApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DictionaryTag } from "../../domain/dictionary.js";
import { MurmurAdmin } from "../services/murmur-admin.js";

export class SetDictionary extends UiHttpApi.CommandService<SetDictionary>()(
  "murmur-admin/set-dictionary",
  {
    api: adminApi.api,
    client: MurmurAdmin,
    endpoint: "setDictionary",
    group: "capabilities",
    invalidates: () => [DictionaryTag],
  }
) {}
