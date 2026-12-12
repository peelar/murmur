import type { WorkspaceId } from "@fonoteka/core";
import { Context } from "effect";

export class ServedWorkspace extends Context.Service<
  ServedWorkspace,
  WorkspaceId
>()("@fonoteka/cli/ServedWorkspace") {}
