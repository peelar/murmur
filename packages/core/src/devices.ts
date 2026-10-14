import { implement } from "@murmur/capability/implement";
import { Clock, Crypto, Effect, Schema } from "effect";

import {
  issueDeviceTokenContract,
  listDevicesContract,
  revokeDeviceContract,
} from "./contracts.js";
import { formatDeviceToken } from "./device-token.js";
import { DeviceIdSchema } from "./device.js";
import { sha256Hex } from "./digest.js";
import { Vault } from "./vault.js";
import { CurrentWorkspace } from "./workspace.js";

type IssueInput = typeof issueDeviceTokenContract.input.Type;

const runIssueDeviceToken = Effect.fn("issueDeviceToken")(
  function* issueDeviceToken({ name }: IssueInput) {
    const { id: workspace } = yield* CurrentWorkspace;
    const vault = yield* Vault;
    const crypto = yield* Crypto.Crypto;

    const deviceId = yield* crypto.randomUUIDv7.pipe(
      Effect.flatMap(Schema.decodeEffect(DeviceIdSchema)),
      Effect.orDie
    );

    const halves = yield* Effect.all([
      crypto.randomUUIDv4,
      crypto.randomUUIDv4,
    ]).pipe(Effect.orDie);

    const secret = halves.join("").replaceAll("-", "");
    const createdAt = yield* Clock.currentTimeMillis;

    yield* vault.registerDevice(workspace, {
      createdAt,
      id: deviceId,
      name,
      tokenSha256: yield* sha256Hex(new TextEncoder().encode(secret)),
    });

    return {
      deviceId,
      token: formatDeviceToken({ deviceId, secret, workspace }),
      workspace,
    };
  }
);

type RevokeInput = typeof revokeDeviceContract.input.Type;

const runRevokeDevice = Effect.fn("revokeDevice")(function* revokeDevice({
  deviceId,
}: RevokeInput) {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;
  const at = yield* Clock.currentTimeMillis;

  return { revoked: yield* vault.revokeDevice(workspace, deviceId, at) };
});

const runListDevices = Effect.fn("listDevices")(function* listDevices() {
  const { id: workspace } = yield* CurrentWorkspace;
  const vault = yield* Vault;

  return { devices: yield* vault.listDevices(workspace) };
});

export const issueDeviceToken = implement(
  issueDeviceTokenContract,
  runIssueDeviceToken
);

export const revokeDevice = implement(revokeDeviceContract, runRevokeDevice);

export const listDevices = implement(listDevicesContract, runListDevices);
