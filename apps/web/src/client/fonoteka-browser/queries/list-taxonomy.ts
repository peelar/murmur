import { browserApi } from "@fonoteka/core/contracts";
import { UiHttpApi } from "effect/ui";

import { TaxonomyTag } from "../../domain/taxonomy.js";
import { FonotekaBrowser } from "../services/fonoteka-browser.js";

export class ListTaxonomy extends UiHttpApi.QueryService<ListTaxonomy>()(
  "fonoteka-browser/list-taxonomy",
  {
    api: browserApi.api,
    client: FonotekaBrowser,
    endpoint: "listTaxonomy",
    group: "capabilities",
    staleTime: "5 minutes",
    tags: [TaxonomyTag],
  }
) {}
