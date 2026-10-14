import { Option, Schema } from "effect";

import { DeviceIdSchema } from "./device.js";
import { WorkspaceIdSchema } from "./workspace.js";

const TOKEN_PATTERN =
  /^mm1\.(?<workspace>[^.]+)\.(?<deviceId>[^.]+)\.(?<secret>[0-9a-f]{64})$/u;

const ParsedToken = Schema.Struct({
  deviceId: DeviceIdSchema,
  secret: Schema.String,
  workspace: WorkspaceIdSchema,
});

export type ParsedDeviceToken = typeof ParsedToken.Type;

const decodeParts = Schema.decodeUnknownOption(ParsedToken);

export const parseDeviceToken = (
  token: string
): Option.Option<ParsedDeviceToken> =>
  Option.flatMap(
    Option.fromNullishOr(TOKEN_PATTERN.exec(token)?.groups),
    decodeParts
  );

export const formatDeviceToken = (parts: ParsedDeviceToken): string =>
  `mm1.${parts.workspace}.${parts.deviceId}.${parts.secret}`;

export const bearerToken = (
  header: string | undefined
): Option.Option<string> =>
  header?.startsWith("Bearer ") === true
    ? Option.some(header.slice("Bearer ".length).trim())
    : Option.none();
