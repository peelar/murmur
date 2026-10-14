import { implement } from "@murmur/capability/implement";
import { Effect, Option } from "effect";

import { listNotesContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

type ListNotesInput = typeof listNotesContract.input.Type;

const runListNotes = Effect.fn("listNotes")(function* listNotes({
  after,
  limit,
}: ListNotesInput) {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;

  return yield* vault.listNotes(
    workspace,
    limit,
    Option.fromUndefinedOr(after)
  );
});

export const listNotes = implement(listNotesContract, runListNotes);
