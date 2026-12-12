import { implement } from "@fonoteka/capability/implement";
import { Effect } from "effect";

import { setDictionaryContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

type SetDictionaryInput = typeof setDictionaryContract.input.Type;

const runSetDictionary = Effect.fn("setDictionary")(function* setDictionary({
  terms,
}: SetDictionaryInput) {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;

  return { terms: yield* vault.setDictionary(workspace, terms) };
});

export const setDictionary = implement(setDictionaryContract, runSetDictionary);
