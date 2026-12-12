import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { Context, Effect, Option, Redacted } from "effect";
import { SqlClient } from "effect/sql";

import { authSchema } from "./people-schema.js";

export interface AuthOptions {
  readonly baseUrl: Option.Option<string>;
  readonly secret: Redacted.Redacted;
}

export const AUTH_BASE_PATH = "/api/auth";

const SESSION_DAYS = 30;

const ownOrigin = (request: Request | undefined) => {
  if (request === undefined) {
    return [];
  }

  const url = new URL(request.url);

  const protocol =
    request.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1);

  return [`${protocol}://${request.headers.get("host") ?? url.host}`];
};

type AuthLogLevel = "debug" | "error" | "info" | "warn";

const SEVERITY = {
  debug: "Debug",
  error: "Error",
  info: "Info",
  warn: "Warn",
} as const;

const UNSET_BASE_URL_WARNING = "[better-auth] Base URL could not be determined";

const makeAuthWith = (
  options: AuthOptions,
  database: ReturnType<typeof drizzle>,
  log: (level: AuthLogLevel, message: string) => void
) =>
  betterAuth({
    advanced: {
      database: { generateId: "uuid" },
      disableOriginCheck: false,
    },
    appName: "Fonoteka",
    basePath: AUTH_BASE_PATH,
    ...Option.match(options.baseUrl, {
      onNone: () => ({ trustedOrigins: ownOrigin }),
      onSome: (baseURL) => ({ baseURL }),
    }),
    database: drizzleAdapter(database, {
      provider: "sqlite",
      schema: authSchema,
    }),
    emailAndPassword: {
      disableSignUp: true,
      enabled: true,
      maxPasswordLength: 128,
      minPasswordLength: 12,
    },
    logger: {
      log: (level, message) => {
        if (!message.startsWith(UNSET_BASE_URL_WARNING)) {
          log(level, message);
        }
      },
    },
    rateLimit: { enabled: true, storage: "memory" },
    secret: Redacted.value(options.secret),
    session: { expiresIn: SESSION_DAYS * 24 * 60 * 60 },
    telemetry: { enabled: false },
    user: {
      additionalFields: {
        role: {
          defaultValue: "member",
          input: false,
          required: true,
          type: "string",
        },
      },
    },
  });

const buildWorkspaceAuth = Effect.fn("WorkspaceAuthInstance.build")(
  function* buildWorkspaceAuth(options: AuthOptions) {
    const sql = yield* SqlClient.SqlClient;
    const context = yield* Effect.context();
    const run = Effect.runPromiseWith(context);

    const database = drizzle(
      // @effect-diagnostics-next-line asyncFunction:off -- Drizzle's proxy driver calls back with a promise; this is the boundary where Better Auth reaches the workspace's Effect SQL connection.
      async (query, params, method) => {
        const rows = await run(sql.unsafe(query, params).values);

        if (method !== "get") {
          return { rows: [...rows] };
        }

        const [first] = rows;

        if (first !== undefined) {
          return { rows: [...first] };
        }

        // SAFETY: Drizzle's proxy driver reads a missing single row as `undefined`; an empty array would decode as a row of nulls. Its callback type cannot say so.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
        return { rows: undefined as unknown as unknown[] };
      }
    );

    const fork = Effect.runForkWith(context);

    return makeAuthWith(options, database, (level, message) => {
      fork(Effect.logWithLevel(SEVERITY[level])(message));
    });
  }
);

export class WorkspaceAuthInstance extends Context.Service<
  WorkspaceAuthInstance,
  ReturnType<typeof makeAuthWith>
>()("@fonoteka/vault/WorkspaceAuthInstance") {
  static readonly build = buildWorkspaceAuth;
}
