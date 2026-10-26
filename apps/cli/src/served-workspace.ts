import type { WorkspaceId } from "@murmur/core";
import { Context } from "effect";

export class ServedWorkspace extends Context.Service<
  ServedWorkspace,
  WorkspaceId
>()("@murmur/cli/ServedWorkspace") {}
