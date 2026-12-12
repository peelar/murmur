import type {
  listTaxonomyContract,
  setTaxonomyContract,
} from "@fonoteka/core/contracts";
import { Query } from "effect/ui";

export const TaxonomyTag = Query.Tag("taxonomy");

export type TaxonomyEntry =
  (typeof listTaxonomyContract.output.Type)["tags"][number];

export type TagDefinition =
  (typeof setTaxonomyContract.input.Type)["tags"][number];
