import { Effect } from "effect";
import { Digest } from "effect/crypto";

export const sha256Hex = Effect.fn("sha256Hex")(function* sha256Hex(
  data: Uint8Array
) {
  const digest = yield* Digest.Digest;

  return yield* digest.digestHex(Digest.sha256, data);
});
