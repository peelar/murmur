import { browserApi } from "@murmur/core/contracts";
import { UiHttpApi } from "effect/ui";

import { TaxonomyTag } from "../../domain/taxonomy.js";
import { MurmurBrowser } from "../services/murmur-browser.js";

export class ListTaxonomy extends UiHttpApi.QueryService<ListTaxonomy>()(
  "murmur-browser/list-taxonomy",
  {
    api: browserApi.api,
    client: MurmurBrowser,
    endpoint: "listTaxonomy",
    group: "capabilities",
    staleTime: "5 minutes",
    tags: [TaxonomyTag],
  }
) {}
