import { ConfigProvider, Effect } from "effect";

const PREFIX = "FONOTEKA_";

const FORMER_PREFIX = "MURMUR_";

const formerName = (path: ConfigProvider.Path): ConfigProvider.Path => {
  const [head, ...rest] = path;
  const name = String(head);

  return name.startsWith(PREFIX)
    ? [`${FORMER_PREFIX}${name.slice(PREFIX.length)}`, ...rest]
    : path;
};

export const withFormerNames = (provider: ConfigProvider.ConfigProvider) =>
  provider.pipe(
    ConfigProvider.orElse(provider.pipe(ConfigProvider.mapInput(formerName)))
  );

export const environmentLayer = ConfigProvider.layer(
  withFormerNames(ConfigProvider.fromEnv())
);

export const usesFormerNames = Effect.gen(function* usesFormerNames() {
  const provider = yield* ConfigProvider.ConfigProvider;
  const former = yield* provider.load([FORMER_PREFIX.slice(0, -1)]);

  return former !== undefined;
}).pipe(Effect.orElseSucceed(() => false));

export const FORMER_NAMES_NOTICE =
  "fonoteka: settings named MURMUR_* still work, but they are now called FONOTEKA_*. Rename them in your environment or .env file; a later release stops reading the old names.";
