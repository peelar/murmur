// @effect-diagnostics anyUnknownInErrorContext:off unsafeEffectTypeAssertion:off missingEffectContext:off -- See to-toolkit.ts: a projection over a heterogeneous list erases error and requirement types at the boundary and recovers them for callers.
import { Data, Effect, Layer, Schema } from "effect";
import type { Context, JsonSchema } from "effect";
import { HttpServerRequest } from "effect/http";
import type { HttpServerResponse } from "effect/http";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpApiMiddleware,
  OpenApi,
} from "effect/http-api";
import type { HttpApi, HttpApiGroup } from "effect/http-api";

import { failureSchemaOf } from "./contract.js";
import type { AnyCapability, AnyContract } from "./contract.js";
import {
  BODY_METHODS,
  GROUP,
  projectHttpApiDefinition,
  pathParamNames,
} from "./http-api-definition.js";
import type {
  AnyHttpApiDefinition,
  AnyHttpGuard,
  ApiOf,
  GroupOf,
  GuardMiddlewareOf,
  HttpApiDefinition,
  MiddlewareKey,
  ProvideMiddleware,
} from "./http-api-definition.js";
import { inputJsonSchemaOf } from "./input-json-schema.js";
import type { RequirementsOf } from "./to-toolkit.js";

export {
  GROUP,
  defineHttpApi,
  type AnyHttpApiDefinition,
  type AnyHttpGuard,
  type ApiOf,
  type EndpointOf,
  type EndpointsOf,
  type GroupOf,
  type GuardMiddlewareOf,
  type HttpApiDefinition,
  type HttpApiDefinitionOptions,
  type HttpGuard,
  type ProvideMiddleware,
} from "./http-api-definition.js";

class UndeclaredFailure extends Data.TaggedError("UndeclaredFailure")<{
  readonly cause: unknown;
  readonly contract: string;
}> {}

const declaredFailuresOnly = (contract: AnyContract) => {
  const isDeclared = Schema.is(failureSchemaOf(contract));

  return <A, R>(
    handled: Effect.Effect<A, unknown, R>
  ): Effect.Effect<A, unknown, R> =>
    Effect.catchIf(
      handled,
      (failure) => !isDeclared(failure),
      (failure) =>
        Effect.die(
          new UndeclaredFailure({ cause: failure, contract: contract.name })
        )
    );
};

export interface HttpProvide<
  Id,
  Service,
  Failure extends Schema.Top,
  Requirements,
> {
  readonly failure: Failure;
  readonly from: (
    request: HttpServerRequest.HttpServerRequest
  ) => Effect.Effect<Service, Failure["Type"], Requirements>;
  readonly tag: Context.Key<Id, Service>;
}

export type AnyHttpProvide = HttpProvide<unknown, unknown, Schema.Top, unknown>;

export type MiddlewareOf<Hooks extends readonly AnyHttpProvide[]> =
  Hooks[number] extends infer Hook
    ? Hook extends {
        readonly failure: infer Failure extends Schema.Top;
        readonly from: (
          request: never
        ) => Effect.Effect<unknown, unknown, infer Requirements>;
        readonly tag: Context.Key<infer Id, unknown>;
      }
      ? ProvideMiddleware<Id, Failure, Requirements>
      : never
    : never;

export type CheckedHook<Hook> = Hook extends {
  readonly failure: infer Failure extends Schema.Top;
  readonly from: (
    request: never
  ) => Effect.Effect<unknown, unknown, infer Requirements>;
  readonly tag: Context.Key<infer Id, infer Service>;
}
  ? HttpProvide<Id, Service, Failure, Requirements>
  : never;

export type CheckedHooks<Hooks extends readonly AnyHttpProvide[]> = {
  readonly [K in keyof Hooks]: CheckedHook<Hooks[K]>;
};

export interface HttpApiProjectionOptions<
  Hooks extends readonly AnyHttpProvide[] = readonly [],
> {
  readonly decodeRefusal?:
    | ((
        refusal: HttpApiError.HttpApiSchemaError
      ) => Effect.Effect<HttpServerResponse.HttpServerResponse>)
    | undefined;
  readonly errors?: readonly Schema.Top[] | undefined;
  readonly prefix?: `/${string}` | undefined;
  readonly provide?: Hooks | undefined;
}

export interface HttpApiProjection<
  Id extends string,
  Caps extends readonly AnyCapability[],
  Middleware extends HttpApiMiddleware.AnyId = never,
> {
  readonly api: ApiOf<Id, Caps, Middleware>;
  readonly layer: Layer.Layer<
    HttpApiGroup.ToService<Id, GroupOf<Caps, Middleware>> | Middleware,
    never,
    | Exclude<RequirementsOf<Caps>, HttpApiMiddleware.Provides<Middleware>>
    | HttpApiMiddleware.Requires<Middleware>
  >;
  readonly openApi: () => OpenApi.OpenAPISpec;
}

type GuardRequest = (
  request: HttpServerRequest.HttpServerRequest
) => Effect.Effect<unknown, unknown, unknown>;

interface GuardedService<Service, Failure extends Schema.Top> {
  readonly failure: Failure;
  readonly tag: Context.Key<unknown, Service>;
}

type GuardRequestFor<Guard> =
  Guard extends GuardedService<infer Service, infer Failure>
    ? (
        request: HttpServerRequest.HttpServerRequest
      ) => Effect.Effect<Service, Failure["Type"], unknown>
    : never;

export type GuardRequestsFor<Guards extends readonly AnyHttpGuard[]> = {
  readonly [K in keyof Guards]: GuardRequestFor<Guards[K]>;
};

type GuardRequirementsOf<Request> = Request extends (
  request: never
) => Effect.Effect<unknown, unknown, infer Requirements>
  ? Requirements
  : never;

export type ImplementationsOf<Contracts extends readonly AnyContract[]> = {
  readonly [K in keyof Contracts]: {
    readonly contract: Contracts[K];
  };
};

export interface ImplementedHttpApi<
  Id extends string,
  Contracts extends readonly AnyContract[],
  Guards extends readonly AnyHttpGuard[],
  Caps extends readonly AnyCapability[],
  Requirements,
> {
  readonly api: ApiOf<Id, Contracts, GuardMiddlewareOf<Guards>>;
  readonly layer: Layer.Layer<
    | HttpApiGroup.ToService<Id, GroupOf<Contracts, GuardMiddlewareOf<Guards>>>
    | GuardMiddlewareOf<Guards>,
    never,
    | Exclude<
        RequirementsOf<Caps>,
        HttpApiMiddleware.Provides<GuardMiddlewareOf<Guards>>
      >
    | Requirements
  >;
  readonly openApi: () => OpenApi.OpenAPISpec;
}

type RequestPart = object | undefined;

const inputOf = (
  contract: AnyContract,
  request: {
    readonly params?: RequestPart;
    readonly payload?: RequestPart;
    readonly query?: RequestPart;
  }
): Effect.Effect<unknown, HttpApiError.HttpApiSchemaError> => {
  if (contract.http === undefined) {
    return Effect.succeed(request.payload);
  }

  const rawField = contract.http.body?.field;

  if (rawField !== undefined) {
    return HttpApiError.HttpApiSchemaError.wrap(
      "Params",
      Schema.decodeEffect(Schema.toType(contract.input))({
        ...request.params,
        ...request.query,
        [rawField]: request.payload,
      })
    );
  }

  const parts = BODY_METHODS.has(contract.http.method)
    ? request.payload
    : request.query;

  if (pathParamNames(contract.http.path).length === 0) {
    return Effect.succeed(parts);
  }

  return HttpApiError.HttpApiSchemaError.wrap(
    "Params",
    Schema.decodeEffect(Schema.toType(contract.input))({
      ...request.params,
      ...parts,
    })
  );
};

const REQUEST_REFUSALS: ReadonlySet<HttpApiError.HttpApiSchemaError["kind"]> =
  new Set(["Headers", "Params", "Payload", "Query"]);

const guardLayer = (
  key: MiddlewareKey,
  guard: AnyHttpGuard,
  from: GuardRequest
): Layer.Layer<never> => {
  const provideFromRequest = (
    httpEffect: Effect.Effect<HttpServerResponse.HttpServerResponse, unknown>
  ) =>
    HttpServerRequest.HttpServerRequest.pipe(
      Effect.flatMap(from),
      Effect.flatMap((service) =>
        Effect.provideService(httpEffect, guard.tag, service)
      )
    );

  // SAFETY: the guard's requirements are erased to `unknown` here; the builder runs middleware in the group layer's context, which the projected layer type requires to hold them.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return Layer.succeed(key, provideFromRequest as never);
};

const refusalLayer = (
  key: MiddlewareKey,
  render: (
    refusal: HttpApiError.HttpApiSchemaError
  ) => Effect.Effect<HttpServerResponse.HttpServerResponse>
): Layer.Layer<never> =>
  HttpApiMiddleware.layerSchemaErrorTransform(
    // SAFETY: the definition built this key with `HttpApiMiddleware.Service` and erased its phantom identity to share it as a plain key.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    key as never,
    (refusal) =>
      REQUEST_REFUSALS.has(refusal.kind)
        ? render(refusal)
        : Effect.fail(refusal)
  );

type Refusal =
  | ((
      refusal: HttpApiError.HttpApiSchemaError
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse>)
  | undefined;

const implementDefinition = (
  definition: AnyHttpApiDefinition,
  capabilities: readonly AnyCapability[],
  froms: readonly GuardRequest[],
  decodeRefusal?: Refusal
) => {
  const { contracts, guards, middleware } = definition;

  // SAFETY: the definition's `api` is the runtime `HttpApi` its contracts project to; its precise type only matters to callers.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
  const api = definition.api as unknown as HttpApi.HttpApi<
    string,
    HttpApiGroup.Constraint
  >;

  if (
    capabilities.length !== contracts.length ||
    capabilities.some(({ contract }, index) => contract !== contracts[index])
  ) {
    throw new Error(
      `implementHttpApi: ${api.identifier} defines ${contracts.map(({ name }) => name).join(", ")}, but the capabilities implement ${capabilities.map(({ contract }) => contract.name).join(", ")}`
    );
  }

  if (froms.length !== guards.length) {
    throw new Error(
      `implementHttpApi: ${api.identifier} declares ${String(guards.length)} guards, but ${String(froms.length)} provide functions were given`
    );
  }

  const implementations: Record<
    string,
    (request: {
      readonly params?: RequestPart;
      readonly payload?: RequestPart;
      readonly query?: RequestPart;
    }) => Effect.Effect<unknown, unknown, unknown>
  > = {};

  for (const capability of capabilities) {
    // SAFETY: `Any` erased this capability's requirements to `unknown`; the projected layer type recovers them from the capability list. HttpApi decodes the payload.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const run = capability.handler as (
      // oxlint-disable-next-line anti-slop/no-unknown-parameters
      input: unknown
    ) => Effect.Effect<unknown, unknown, unknown>;

    const failureGuard =
      capability.contract.http === undefined
        ? <A, E, R>(handled: Effect.Effect<A, E, R>) => handled
        : declaredFailuresOnly(capability.contract);

    implementations[capability.contract.name] = (request) =>
      Effect.flatMap(inputOf(capability.contract, request), (input) =>
        failureGuard(run(input))
      );
  }

  // SAFETY: `handleAll` wants a record keyed by the group's endpoint identifiers with each handler typed to its endpoint; that is what `implementations` is at runtime, but a loop cannot say so. `never` is accepted by every parameter type, so the call stays checked on its return side.
  const built = HttpApiBuilder.group(api, GROUP, (handlers) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    handlers.handleAll(implementations as never)
  );

  const guardLayers = guards.map((guard, index) => {
    const key = middleware.guards[index];
    const from = froms[index];

    if (key === undefined || from === undefined) {
      throw new Error(
        `implementHttpApi: ${api.identifier} has no middleware for guard ${String(index)}`
      );
    }

    return guardLayer(key, guard, from);
  });

  const middlewareLayers =
    middleware.refusal === undefined || decodeRefusal === undefined
      ? guardLayers
      : [...guardLayers, refusalLayer(middleware.refusal, decodeRefusal)];

  const [firstMiddleware, ...otherMiddleware] = middlewareLayers;

  const layer =
    firstMiddleware === undefined
      ? built
      : Layer.provideMerge(
          built,
          Layer.mergeAll(firstMiddleware, ...otherMiddleware)
        );

  const emptyInputsByOperationId: ReadonlyMap<string, JsonSchema.JsonSchema> =
    new Map(
      contracts
        .filter((contract) => Object.keys(contract.input.fields).length === 0)
        .map((contract) => [
          `${GROUP}.${contract.name}`,
          inputJsonSchemaOf(contract.input),
        ])
    );

  const openApi = (): OpenApi.OpenAPISpec => {
    const document = OpenApi.fromApi(api);

    if (emptyInputsByOperationId.size === 0) {
      return document;
    }

    const paths = Object.fromEntries(
      Object.entries(document.paths).map(([path, pathItem]) => {
        const operation = pathItem.post;
        const requestBody = operation?.requestBody;

        const inputSchema =
          operation === undefined
            ? undefined
            : emptyInputsByOperationId.get(operation.operationId);

        if (
          operation === undefined ||
          requestBody === undefined ||
          inputSchema === undefined
        ) {
          return [path, pathItem];
        }

        const content = Object.fromEntries(
          Object.entries(requestBody.content).map(
            ([contentType, mediaType]) => [
              contentType,
              { ...mediaType, schema: inputSchema },
            ]
          )
        );

        return [
          path,
          {
            ...pathItem,
            post: {
              ...operation,
              requestBody: { ...requestBody, content },
            },
          },
        ];
      })
    );

    return { ...document, paths };
  };

  return { api: definition.api, layer, openApi };
};

export const implementHttpApi = <
  const Id extends string,
  const Contracts extends readonly AnyContract[],
  const Guards extends readonly AnyHttpGuard[],
  const Caps extends readonly AnyCapability[],
  const Requests extends readonly GuardRequest[] = readonly [],
>(
  definition: HttpApiDefinition<Id, Contracts, Guards>,
  capabilities: Caps & ImplementationsOf<Contracts>,
  options?: {
    readonly provide?: (Requests & GuardRequestsFor<Guards>) | undefined;
  }
): ImplementedHttpApi<
  Id,
  Contracts,
  Guards,
  Caps,
  GuardRequirementsOf<Requests[number]>
> => {
  const implemented = implementDefinition(
    // SAFETY: `HttpApiDefinition` is the precise form of `AnyHttpApiDefinition`; only its type parameters differ.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
    definition as unknown as AnyHttpApiDefinition,
    capabilities,
    options?.provide ?? []
  );

  // SAFETY: `implementDefinition` builds the group layer for exactly the definition's API, plus one middleware service per guard, which is what `ImplementedHttpApi["layer"]` spells out.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
  return implemented as unknown as ImplementedHttpApi<
    Id,
    Contracts,
    Guards,
    Caps,
    GuardRequirementsOf<Requests[number]>
  >;
};

export const toHttpApi = <
  const Id extends string,
  const Caps extends readonly [AnyCapability, ...AnyCapability[]],
  const Hooks extends readonly AnyHttpProvide[] = readonly [],
>(
  id: Id,
  capabilities: Caps,
  options?: HttpApiProjectionOptions<Hooks> & {
    readonly provide?: CheckedHooks<Hooks> | undefined;
  }
): HttpApiProjection<Id, Caps, MiddlewareOf<Hooks>> => {
  const hooks: readonly AnyHttpProvide[] = options?.provide ?? [];

  const definition = projectHttpApiDefinition(
    id,
    capabilities.map(({ contract }) => contract),
    {
      errors: options?.errors,
      guards: hooks.map(({ failure, tag }) => ({ failure, tag })),
      prefix: options?.prefix,
    },
    options?.decodeRefusal !== undefined
  );

  const implemented = implementDefinition(
    definition,
    capabilities,
    hooks.map(({ from }) => from),
    options?.decodeRefusal
  );

  // SAFETY: the API and layer come from exactly these capabilities and hooks; `HttpApiProjection` names them precisely for callers.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
  return implemented as unknown as HttpApiProjection<
    Id,
    Caps,
    MiddlewareOf<Hooks>
  >;
};
