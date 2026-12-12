import { Predicate, Schema, SchemaAST } from "effect";
import type { Context } from "effect";
import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
  HttpApiSchema,
  OpenApi,
} from "effect/http-api";

import { ApprovalDenied } from "./approval-denied.js";
import type {
  AnyCapability,
  AnyContract,
  FailureOf,
  HttpMethod,
  HttpRoute,
  HttpRouteOf,
  InputOf,
  InputSchema,
  NameOf,
  OutputOf,
  PathParamNames,
  PlainSchema,
  RawBodyFieldOf,
} from "./contract.js";

export const GROUP = "capabilities";

// SAFETY: `HttpApiEndpoint.post` checks at the type level that the error schema is not a streaming schema, through a non-exported conditional type that a generic `Failure` cannot satisfy. A plain schema is never a stream, so the runtime call goes through this loosely typed alias and `EndpointOf` names the precise endpoint type separately.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
const post = HttpApiEndpoint.post as unknown as (
  name: string,
  path: `/${string}`,
  options: {
    readonly error: Schema.Top | readonly Schema.Top[];
    readonly payload: InputSchema;
    readonly success: PlainSchema;
  }
) => HttpApiEndpoint.Constraint;

// SAFETY: as for `post`: `HttpApiEndpoint.make(method)` rejects a generic error schema only through its non-exported stream check, and `RoutedEndpointOf` names the precise endpoint type separately.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
const route = HttpApiEndpoint.make as unknown as (method: HttpMethod) => (
  name: string,
  path: `/${string}`,
  options: {
    readonly error: Schema.Top | readonly Schema.Top[];
    readonly params?: Schema.Top | undefined;
    readonly payload?: Schema.Top | undefined;
    readonly query?: Schema.Top | undefined;
    readonly success: PlainSchema;
  }
) => HttpApiEndpoint.Constraint;

export const BODY_METHODS: ReadonlySet<HttpMethod> = new Set([
  "PATCH",
  "POST",
  "PUT",
]);

type BodyMethod = "PATCH" | "POST" | "PUT";

export const pathParamNames = (path: string): readonly string[] =>
  path
    .split("/")
    .filter((segment) => segment.startsWith(":"))
    .map((segment) => segment.slice(1));

const DEFAULT_FAILURE_STATUS = 422;

const withFailureStatus = (failure: Schema.Top): Schema.Top =>
  failure.ast.annotations?.httpApiStatus === undefined
    ? failure.annotate({ httpApiStatus: DEFAULT_FAILURE_STATUS })
    : failure;

const membersOf = (failure: Schema.Top): readonly Schema.Top[] => {
  if (
    !SchemaAST.isUnion(failure.ast) ||
    failure.ast.annotations?.httpApiStatus !== undefined ||
    !Predicate.hasProperty(failure, "members") ||
    !Array.isArray(failure.members)
  ) {
    return [failure];
  }

  return failure.members.filter((member) => Schema.isSchema(member));
};

const httpFailure = (contract: AnyContract): readonly Schema.Top[] => [
  ...membersOf(contract.failure).map(withFailureStatus),
  ...(contract.needsApproval ? [ApprovalDenied] : []),
];

type ParamFieldsOf<C, Path extends string> = Pick<
  InputOf<C>["fields"],
  PathParamNames<Path> & keyof InputOf<C>["fields"]
>;

type RestFieldsOf<C, Path extends string> = Omit<
  InputOf<C>["fields"],
  PathParamNames<Path>
>;

type QueryFieldsOf<C, Route extends HttpRoute> = Omit<
  InputOf<C>["fields"],
  PathParamNames<Route["path"]> | RawBodyFieldOf<Route>
>;

type RawBodySchemaOf<
  C,
  Route extends HttpRoute,
> = InputOf<C>["fields"][RawBodyFieldOf<Route> & keyof InputOf<C>["fields"]];

type RoutedEndpointOf<
  C,
  Route extends HttpRoute,
> = HttpApiEndpoint.HttpApiEndpoint<
  NameOf<C>,
  Route["method"],
  Route["path"],
  [PathParamNames<Route["path"]>] extends [never]
    ? never
    : Schema.Struct<ParamFieldsOf<C, Route["path"]>>,
  [RawBodyFieldOf<Route>] extends [never]
    ? Route["method"] extends BodyMethod
      ? never
      : Schema.Struct<RestFieldsOf<C, Route["path"]>>
    : Schema.Struct<QueryFieldsOf<C, Route>>,
  [RawBodyFieldOf<Route>] extends [never]
    ? Route["method"] extends BodyMethod
      ? Schema.Struct<RestFieldsOf<C, Route["path"]>>
      : never
    : RawBodySchemaOf<C, Route>,
  never,
  OutputOf<C>,
  FailureOf<C> | typeof HttpApiError.BadRequestNoContent
>;

export type EndpointOf<C> =
  HttpRouteOf<C> extends HttpRoute
    ? RoutedEndpointOf<C, HttpRouteOf<C>>
    : PostEndpointOf<C>;

type PostEndpointOf<C> = ReturnType<
  typeof HttpApiEndpoint.post<
    NameOf<C>,
    `/${NameOf<C>}`,
    never,
    never,
    InputOf<C>,
    never,
    OutputOf<C>,
    FailureOf<C> | typeof HttpApiError.BadRequestNoContent
  >
>;

export type Projectable = AnyCapability | AnyContract;

const groupFor = <
  const Endpoints extends readonly [
    HttpApiEndpoint.Constraint,
    ...HttpApiEndpoint.Constraint[],
  ],
>(
  ...endpoints: Endpoints
) => HttpApiGroup.make(GROUP).add(...endpoints);

const apiFor = <const Id extends string, Group extends HttpApiGroup.Constraint>(
  id: Id,
  group: Group
) =>
  HttpApi.make(id)
    .add(group)
    .annotateMerge(OpenApi.annotations({ title: id }));

export type EndpointsOf<Items extends readonly Projectable[]> = {
  readonly [K in keyof Items]: EndpointOf<Items[K]>;
};

type UnmiddledGroupOf<Items extends readonly Projectable[]> = ReturnType<
  typeof groupFor<
    EndpointsOf<Items> extends readonly [
      HttpApiEndpoint.Constraint,
      ...HttpApiEndpoint.Constraint[],
    ]
      ? EndpointsOf<Items>
      : never
  >
>;

export type GroupOf<
  Items extends readonly Projectable[],
  Middleware extends HttpApiMiddleware.AnyId = never,
> = [Middleware] extends [never]
  ? UnmiddledGroupOf<Items>
  : HttpApiGroup.HttpApiGroup<
      typeof GROUP,
      HttpApiEndpoint.AddMiddleware<EndpointsOf<Items>[number], Middleware>
    >;

export type ApiOf<
  Id extends string,
  Items extends readonly Projectable[],
  Middleware extends HttpApiMiddleware.AnyId = never,
> = ReturnType<typeof apiFor<Id, GroupOf<Items, Middleware>>>;

export interface ProvideMiddleware<
  Id,
  Failure extends Schema.Top,
  Requirements,
> {
  readonly "~effect/http-api/HttpApiMiddleware": {
    readonly clientError: never;
    readonly error: Failure;
    readonly provides: Id;
    readonly requiredForClient: false;
    readonly requires: Requirements;
  };
}

export interface HttpGuard<Id, Service, Failure extends Schema.Top> {
  readonly failure: Failure;
  readonly tag: Context.Key<Id, Service>;
}

export type AnyHttpGuard = HttpGuard<unknown, unknown, Schema.Top>;

export type GuardMiddlewareOf<Guards extends readonly AnyHttpGuard[]> =
  Guards[number] extends infer Guard
    ? Guard extends {
        readonly failure: infer Failure extends Schema.Top;
        readonly tag: Context.Key<infer Id, unknown>;
      }
      ? ProvideMiddleware<Id, Failure, never>
      : never
    : never;

export type MiddlewareKey = Context.Key<HttpApiMiddleware.AnyId, unknown>;

export interface HttpApiDefinition<
  Id extends string,
  Contracts extends readonly AnyContract[],
  Guards extends readonly AnyHttpGuard[],
> {
  readonly api: ApiOf<Id, Contracts, GuardMiddlewareOf<Guards>>;
  readonly contracts: Contracts;
  readonly guards: Guards;
  readonly middleware: {
    readonly guards: readonly MiddlewareKey[];
    readonly refusal: MiddlewareKey | undefined;
  };
}

export type AnyHttpApiDefinition = HttpApiDefinition<
  string,
  readonly AnyContract[],
  readonly AnyHttpGuard[]
>;

export interface HttpApiDefinitionOptions<
  Guards extends readonly AnyHttpGuard[] = readonly [],
> {
  readonly errors?: readonly Schema.Top[] | undefined;
  readonly guards?: Guards | undefined;
  readonly prefix?: `/${string}` | undefined;
}

const rawBytes = (contentType: string) =>
  Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array({ contentType }));

const requestSchemas = (http: HttpRoute, input: Schema.Top) => {
  if (http.body !== undefined) {
    return { payload: rawBytes(http.body.contentType), query: input };
  }

  return BODY_METHODS.has(http.method) ? { payload: input } : { query: input };
};

const routedEndpoint = (
  contract: AnyContract,
  http: HttpRoute,
  error: readonly Schema.Top[]
): HttpApiEndpoint.Constraint => {
  const names = pathParamNames(http.path);
  const { fields } = contract.input;

  for (const name of names) {
    if (!Object.hasOwn(fields, name)) {
      throw new Error(
        `toHttpApi: ${contract.name}'s path ${http.path} names :${name}, which is not an input field`
      );
    }
  }

  const params = Object.fromEntries(
    Object.entries(fields).filter(([name]) => names.includes(name))
  );

  const rawField = http.body?.field;

  if (rawField !== undefined && !Object.hasOwn(fields, rawField)) {
    throw new Error(
      `toHttpApi: ${contract.name}'s raw body names ${rawField}, which is not an input field`
    );
  }

  const input =
    names.length === 0 && rawField === undefined
      ? contract.input
      : Schema.Struct(
          Object.fromEntries(
            Object.entries(fields).filter(
              ([name]) => !names.includes(name) && name !== rawField
            )
          )
        );

  const success =
    http.response === undefined
      ? contract.output
      : rawBytes(http.response.contentType);

  return route(http.method)(contract.name, http.path, {
    error,
    params: names.length === 0 ? undefined : Schema.Struct(params),
    success,
    ...requestSchemas(http, input),
  });
};

interface DefinedMiddleware {
  readonly key: MiddlewareKey;
}

const guardKey = (
  id: string,
  guard: AnyHttpGuard,
  index: number
): MiddlewareKey => {
  const key = HttpApiMiddleware.Service<DefinedMiddleware>()(
    `@fonoteka/capability/${id}/provide/${String(index)}`,
    { error: guard.failure }
  );

  // SAFETY: the key is the middleware service the implementation layer builds; its phantom identity is recovered for callers by `GuardMiddlewareOf`.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
  return key as unknown as MiddlewareKey;
};

const refusalKey = (id: string): MiddlewareKey => {
  const key = HttpApiMiddleware.Service<DefinedMiddleware>()(
    `@fonoteka/capability/${id}/decode-refusal`
  );

  // SAFETY: as for `guardKey`: the key is the middleware service the implementation layer builds.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
  return key as unknown as MiddlewareKey;
};

const withMiddleware = (
  group: HttpApiGroup.Constraint,
  middleware: readonly MiddlewareKey[]
): HttpApiGroup.Constraint => {
  const [next, ...others] = middleware;

  if (next === undefined) {
    return group;
  }

  // SAFETY: every group here comes from `groupFor`, an `HttpApiGroup`; `middleware` changes only each endpoint's middleware services, which `GroupOf` recomputes for callers from the same guards.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const httpGroup = group as HttpApiGroup.Top;

  return withMiddleware(httpGroup.middleware(next), others);
};

const withPrefix = <Id extends string>(
  api: HttpApi.HttpApi<Id, HttpApiGroup.Constraint>,
  prefix: `/${string}` | undefined
): HttpApi.HttpApi<Id, HttpApiGroup.Constraint> => {
  if (prefix === undefined) {
    return api;
  }

  // SAFETY: prefixing changes endpoint paths only; the builder, the client, and OpenAPI read the prefixed paths at runtime.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
  return api.prefix(prefix) as unknown as HttpApi.HttpApi<
    Id,
    HttpApiGroup.Constraint
  >;
};

export const projectHttpApiDefinition = (
  id: string,
  contracts: readonly AnyContract[],
  options: HttpApiDefinitionOptions<readonly AnyHttpGuard[]> | undefined,
  refusal: boolean
): AnyHttpApiDefinition => {
  const hostErrors = options?.errors ?? [];
  const guards = options?.guards ?? [];

  const endpoints = contracts.map((contract) => {
    const error = [
      HttpApiError.BadRequestNoContent,
      ...httpFailure(contract),
      ...hostErrors,
    ];

    return contract.http === undefined
      ? post(contract.name, `/${contract.name}`, {
          error,
          payload: contract.input,
          success: contract.output,
        })
      : routedEndpoint(contract, contract.http, error);
  });

  const [first, ...rest] = endpoints;

  if (first === undefined) {
    throw new Error("toHttpApi needs at least one capability");
  }

  const middleware = {
    guards: guards.map((guard, index) => guardKey(id, guard, index)),
    refusal: refusal ? refusalKey(id) : undefined,
  };

  const api = withPrefix(
    apiFor(
      id,
      withMiddleware(groupFor(first, ...rest), [
        ...middleware.guards,
        ...(middleware.refusal === undefined ? [] : [middleware.refusal]),
      ])
    ),
    options?.prefix
  );

  return {
    // SAFETY: prefixing changes endpoint paths but not the API id, group id, or schemas. `ApiOf` names the endpoints these contracts project to, which is what the runtime value holds.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
    api: api as unknown as AnyHttpApiDefinition["api"],
    contracts,
    guards,
    middleware,
  };
};

export const defineHttpApi = <
  const Id extends string,
  const Contracts extends readonly [AnyContract, ...AnyContract[]],
  const Guards extends readonly AnyHttpGuard[] = readonly [],
>(
  id: Id,
  contracts: Contracts,
  options?: HttpApiDefinitionOptions<Guards>
): HttpApiDefinition<Id, Contracts, Guards> => {
  const definition = projectHttpApiDefinition(id, contracts, options, false);

  // SAFETY: `projectHttpApiDefinition` builds the API from exactly these contracts and guards; the generic parameters only name them precisely for callers.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions
  return definition as unknown as HttpApiDefinition<Id, Contracts, Guards>;
};
