import { Crypto, Effect, Schema } from "effect";

const encodeHex = Schema.encodeEffect(Schema.Uint8ArrayFromHex);

export const sha256Hex = Effect.fn("sha256Hex")(function* sha256Hex(
  data: Uint8Array
) {
  const crypto = yield* Crypto.Crypto;
  const digest = yield* crypto.digest("SHA-256", data).pipe(Effect.orDie);

  return yield* encodeHex(digest).pipe(Effect.orDie);
});
