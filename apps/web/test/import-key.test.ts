import { assert, describe, it } from "@effect/vitest";
import { captureNoteContract } from "@fonoteka/core/contracts";
import { Effect, Equal, Schema } from "effect";

import { importKey } from "../src/app/import/import-key.js";

const decodeKey = Schema.decodeUnknownEffect(
  captureNoteContract.input.fields.idempotencyKey
);

const copyOf = (bytes: Uint8Array) => new Uint8Array(bytes);

describe("the key that makes importing a file again harmless", () => {
  it.effect.prop(
    "is the same for the same person and bytes, and one the capture contract accepts",
    { bytes: Schema.Uint8Array, owner: Schema.String },
    ({ bytes, owner }) =>
      Effect.gen(function* repeats() {
        const key = yield* importKey(owner, copyOf(bytes));

        assert.strictEqual(yield* importKey(owner, copyOf(bytes)), key);
        assert.strictEqual(yield* decodeKey(String(key)), key);
      })
  );

  it.effect.prop(
    "differs for different bytes, and for another person's copy of the same file",
    { left: Schema.Uint8Array, right: Schema.Uint8Array },
    ({ left, right }) =>
      Effect.gen(function* differs() {
        const key = yield* importKey("alex", copyOf(left));

        assert.notStrictEqual(yield* importKey("sam", copyOf(left)), key);

        if (!Equal.equals([...left], [...right])) {
          assert.notStrictEqual(yield* importKey("alex", copyOf(right)), key);
        }
      })
  );

  it.effect("stays what it was in the release that first imported a file", () =>
    Effect.gen(function* pinned() {
      assert.strictEqual(
        yield* importKey("alex", new TextEncoder().encode("abc")),
        "8aec53a6-5f71-8425-8ad8-bbf1a8ad0f6f"
      );
    })
  );
});
