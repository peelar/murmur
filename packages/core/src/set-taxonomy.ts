import { implement } from "@fonoteka/capability/implement";
import { Effect } from "effect";

import { setTaxonomyContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

type SetTaxonomyInput = typeof setTaxonomyContract.input.Type;

const runSetTaxonomy = Effect.fn("setTaxonomy")(function* setTaxonomy({
  tags,
}: SetTaxonomyInput) {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;

  return { tags: yield* vault.setTaxonomy(workspace, tags) };
});

export const setTaxonomy = implement(setTaxonomyContract, runSetTaxonomy);
