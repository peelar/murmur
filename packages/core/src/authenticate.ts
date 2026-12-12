import { Effect, Option } from "effect";

import { bearerToken, parseDeviceToken } from "./device-token.js";
import { sha256Hex } from "./digest.js";
import { Forbidden } from "./forbidden.js";
import { People } from "./people.js";
import type { PersonId, Role } from "./person.js";
import { Unauthenticated } from "./unauthenticated.js";
import { Vault } from "./vault.js";
import type { Caller, WorkspaceId } from "./workspace.js";

const refuse = (reason: string) => new Unauthenticated({ reason });

interface Holder {
  readonly person: PersonId | null;
  readonly role: Role;
}

const ownerRole = Effect.fn("ownerRole")(function* ownerRole(
  workspace: WorkspaceId,
  owner: PersonId | null
) {
  if (owner === null) {
    return Option.some<Holder>({ person: null, role: "admin" });
  }

  const people = yield* People;

  const found = yield* people.lookup(workspace, owner).pipe(Effect.orDie);

  return found.pipe(
    Option.map((person): Holder => ({ person: person.id, role: person.role }))
  );
});

export const authenticateBearer = Effect.fn("authenticateBearer")(
  function* authenticateBearer(header: string | undefined) {
    const parsed = Option.flatMap(bearerToken(header), parseDeviceToken);

    if (Option.isNone(parsed)) {
      return yield* refuse(
        "Send Authorization: Bearer <device token>. Create one in the notes browser under Devices, or with `fonoteka issueDeviceToken --name <device>`."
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

    const owner = yield* ownerRole(workspace, device.value.ownerId);

    if (Option.isNone(owner)) {
      return yield* refuse(
        "The person who registered this device no longer has an account."
      );
    }

    return {
      deviceId,
      id: workspace,
      ...owner.value,
    } satisfies Caller;
  }
);

export const authenticateSession = Effect.fn("authenticateSession")(
  function* authenticateSession(workspace: WorkspaceId, headers: Headers) {
    const people = yield* People;

    const person = yield* people
      .sessionOf(workspace, headers)
      .pipe(Effect.orDie);

    if (Option.isNone(person)) {
      return yield* refuse("Sign in to Fonoteka to continue.");
    }

    return {
      deviceId: null,
      id: workspace,
      person: person.value.id,
      role: person.value.role,
    } satisfies Caller;
  }
);

export const requireAdmin = (caller: Caller) =>
  caller.role === "admin"
    ? Effect.succeed(caller)
    : Effect.fail(
        new Forbidden({ reason: "Only an admin can manage people." })
      );
