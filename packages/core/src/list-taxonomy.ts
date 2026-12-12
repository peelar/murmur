import { implement } from "@fonoteka/capability/implement";
import { Effect } from "effect";

import { listTaxonomyContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

const runListTaxonomy = Effect.fn("listTaxonomy")(function* listTaxonomy() {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;

  return { tags: yield* vault.getTaxonomy(workspace) };
});

export const listTaxonomy = implement(listTaxonomyContract, runListTaxonomy);
