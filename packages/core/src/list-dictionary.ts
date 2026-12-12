import { implement } from "@fonoteka/capability/implement";
import { Effect } from "effect";

import { listDictionaryContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

const runListDictionary = Effect.fn("listDictionary")(
  function* listDictionary() {
    const { id: workspace } = yield* CurrentWorkspace;
    const vault = yield* Vault;

    return { terms: yield* vault.getDictionary(workspace) };
  }
);

export const listDictionary = implement(
  listDictionaryContract,
  runListDictionary
);
