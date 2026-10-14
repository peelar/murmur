import { implement } from "@murmur/capability/implement";
import { Effect } from "effect";

import { searchNotesContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

type SearchNotesInput = typeof searchNotesContract.input.Type;

const runSearchNotes = Effect.fn("searchNotes")(function* searchNotes({
  limit,
  query,
}: SearchNotesInput) {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;

  return { notes: yield* vault.search(workspace, query, limit) };
});

export const searchNotes = implement(searchNotesContract, runSearchNotes);
