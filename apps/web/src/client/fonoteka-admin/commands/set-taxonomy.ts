import { adminApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { TaxonomyTag } from "../../domain/taxonomy.js";
import { FonotekaAdmin } from "../services/fonoteka-admin.js";

export class SetTaxonomy extends UiHttpApi.CommandService<SetTaxonomy>()(
  "fonoteka-admin/set-taxonomy",
  {
    api: adminApi.api,
    client: FonotekaAdmin,
    endpoint: "setTaxonomy",
    group: "capabilities",
    invalidates: () => [TaxonomyTag],
  }
) {}
