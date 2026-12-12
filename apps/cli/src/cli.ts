#!/usr/bin/env node

import { NodeRuntime } from "@effect/platform-node";
import { Approval } from "@fonoteka/capability";
import { Effect, Layer, Logger } from "effect";

import { runCommand } from "./command.js";
import { environmentLayer } from "./environment.js";
import { nodePlatform } from "./node-platform.js";
import { selfHostFromConfig } from "./self-host.js";

const program = runCommand(process.argv.slice(2)).pipe(
  Effect.provide(
    Layer.mergeAll(selfHostFromConfig, Approval.denyAll).pipe(
      Layer.provideMerge(nodePlatform),
      Layer.provideMerge(environmentLayer)
    )
  ),
  Effect.provideService(Logger.LogToStderr, true)
);

NodeRuntime.runMain(program);
