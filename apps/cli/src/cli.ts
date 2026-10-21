#!/usr/bin/env node

import { NodeRuntime, NodeServices } from "@effect/platform-node";
import { Approval } from "@murmur/capability";
import { Effect, Layer, Logger } from "effect";

import { runCommand } from "./command.js";
import { selfHostFromConfig } from "./self-host.js";

const program = runCommand(process.argv.slice(2)).pipe(
  Effect.provide(
    Layer.mergeAll(selfHostFromConfig, Approval.denyAll).pipe(
      Layer.provideMerge(NodeServices.layer)
    )
  ),
  Effect.provideService(Logger.LogToStderr, true)
);

NodeRuntime.runMain(program);
