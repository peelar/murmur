import { implement } from "@murmur/capability/implement";
import { Effect } from "effect";

import { Classifier } from "./classifier.js";
import { listTaxonomyContract } from "./contracts.js";

const runListTaxonomy = Effect.fn("listTaxonomy")(function* listTaxonomy() {
  const classifier = yield* Classifier;

  return { tags: classifier.taxonomy };
});

export const listTaxonomy = implement(listTaxonomyContract, runListTaxonomy);
