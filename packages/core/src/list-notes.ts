import { implement } from "@fonoteka/capability/implement";
import { Effect, Option } from "effect";

import { listNotesContract } from "./contracts.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace, noteReader } from "./workspace.js";

type ListNotesInput = typeof listNotesContract.input.Type;

const runListNotes = Effect.fn("listNotes")(function* listNotes({
  after,
  limit,
}: ListNotesInput) {
  const caller = yield* CurrentWorkspace;
  const vault = yield* Vault;

  return yield* vault.listNotes(
    caller.id,
    limit,
    Option.fromUndefinedOr(after),
    noteReader(caller)
  );
});

export const listNotes = implement(listNotesContract, runListNotes);
