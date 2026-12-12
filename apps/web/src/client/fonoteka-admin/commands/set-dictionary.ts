import { adminApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { DictionaryTag } from "../../domain/dictionary.js";
import { FonotekaAdmin } from "../services/fonoteka-admin.js";

export class SetDictionary extends UiHttpApi.CommandService<SetDictionary>()(
  "fonoteka-admin/set-dictionary",
  {
    api: adminApi.api,
    client: FonotekaAdmin,
    endpoint: "setDictionary",
    group: "capabilities",
    invalidates: () => [DictionaryTag],
  }
) {}
