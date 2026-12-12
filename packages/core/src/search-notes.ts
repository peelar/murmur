import { implement } from "@fonoteka/capability/implement";
import { Effect } from "effect";

import { searchNotesContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace, noteReader } from "./workspace.js";

type SearchNotesInput = typeof searchNotesContract.input.Type;

const runSearchNotes = Effect.fn("searchNotes")(function* searchNotes({
  limit,
  query,
}: SearchNotesInput) {
  const caller = yield* CurrentWorkspace;
  const vault = yield* Vault;

  return {
    notes: yield* vault.search(caller.id, query, limit, noteReader(caller)),
  };
});

export const searchNotes = implement(searchNotesContract, runSearchNotes);
