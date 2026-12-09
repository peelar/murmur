#!/usr/bin/env node

import { NodeRuntime } from "@effect/platform-node";
import { Approval } from "@murmur/capability";
import { Effect, Layer, Logger } from "effect";

import { runCommand } from "./command.js";
import { nodePlatform } from "./node-platform.js";
import { selfHostFromConfig } from "./self-host.js";

const program = runCommand(process.argv.slice(2)).pipe(
  Effect.provide(
    Layer.mergeAll(selfHostFromConfig, Approval.denyAll).pipe(
      Layer.provideMerge(nodePlatform)
    )
  ),
  Effect.provideService(Logger.LogToStderr, true)
);

NodeRuntime.runMain(program);
