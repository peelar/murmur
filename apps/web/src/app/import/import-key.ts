import { Effect, Schema } from "effect";
import { Hex } from "effect/encoding";

import { IdempotencyKeySchema } from "../record/keep-take.js";

const UUID_VERSION_8 = 0x80;

const UUID_VARIANT = 0x80;

const sha256 = (bytes: BufferSource) =>
  Effect.tryPromise(
    // @effect-diagnostics-next-line asyncFunction:off -- Web Crypto hashing is a native browser promise.
    async () => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  );

export const importKey = Effect.fnUntraced(function* importKey(
  owner: string,
  bytes: BufferSource
) {
  const content = yield* sha256(bytes);
  const person = new TextEncoder().encode(owner);
  const salted = new Uint8Array(person.length + content.length);
  salted.set(person);
  salted.set(content, person.length);
  const digest = yield* sha256(salted);
  const id = digest.slice(0, 16);
  id[6] = ((id[6] ?? 0) % 16) + UUID_VERSION_8;
  id[8] = ((id[8] ?? 0) % 64) + UUID_VARIANT;
  const hex = Hex.encode(id);

  return yield* Schema.decodeEffect(IdempotencyKeySchema)(
    [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20),
    ].join("-")
  ).pipe(Effect.orDie);
});
