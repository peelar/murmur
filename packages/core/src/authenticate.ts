import { Effect, Option } from "effect";

import { bearerToken, parseDeviceToken } from "./device-token.js";
import { sha256Hex } from "./digest.js";
import { Unauthenticated } from "./unauthenticated.js";
import { Vault } from "./vault.js";
import type { CurrentWorkspace } from "./workspace.js";

const refuse = (reason: string) => new Unauthenticated({ reason });

export const authenticateBearer = Effect.fn("authenticateBearer")(
  function* authenticateBearer(header: string | undefined) {
    const parsed = Option.flatMap(bearerToken(header), parseDeviceToken);

    if (Option.isNone(parsed)) {
      return yield* refuse(
        "Send Authorization: Bearer <device token>. Mint one with `murmur issueDeviceToken --name <device>`."
      );
    }

    const { deviceId, secret, workspace } = parsed.value;
    const vault = yield* Vault;

    const device = yield* vault
      .findDevice(workspace, deviceId)
      .pipe(Effect.orDie);

    const presented = yield* sha256Hex(new TextEncoder().encode(secret));

    if (
      Option.isNone(device) ||
      device.value.revokedAt !== null ||
      device.value.tokenSha256 !== presented
    ) {
      return yield* refuse("The device token is unknown or has been revoked.");
    }

    return {
      deviceId,
      id: workspace,
    } satisfies CurrentWorkspace["Service"];
  }
);
