import { adminApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { TaxonomyTag } from "../../domain/taxonomy.js";
import { MurmurAdmin } from "../services/murmur-admin.js";

export class SetTaxonomy extends UiHttpApi.CommandService<SetTaxonomy>()(
  "murmur-admin/set-taxonomy",
  {
    api: adminApi.api,
    client: MurmurAdmin,
    endpoint: "setTaxonomy",
    group: "capabilities",
    invalidates: () => [TaxonomyTag],
  }
) {}
