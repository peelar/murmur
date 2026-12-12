# Developing Fonoteka

For installation and server configuration, see [Self-hosting](docs/self-hosting.md).

## Before you start

Read [AGENTS.md](AGENTS.md) for repository rules, [VISION.md](VISION.md) for intent, and [.brain/spec.md](.brain/spec.md) for the product spec. Record architectural decisions and their reversal conditions in [.brain/decisions.md](.brain/decisions.md).

Fonoteka builds on [rat-stack](https://ratstack.sh), using Effect, XState, and Alchemy. Exact stack versions live in the workspace manifests and must stay pinned.

## Set up

Use Node.js `>=24.18.0` and pnpm `11.3.0`. On this machine, invoke pnpm through mise:

```sh
mise x pnpm@11.3.0 -- pnpm install
mise x pnpm@11.3.0 -- pnpm vendor:agent-sources
mise x pnpm@11.3.0 -- pnpm turbo run build
```

Before writing Effect or XState code, read the installed Effect `AGENTS.md` and the vendored sources under `.agent_sources/github.com/`, including Effect's `LLMS.md`. Do not commit populated source mirrors or local vault data.

Environment variables and recommended model defaults are declared in [.env.schema](.env.schema). Jev selects tags; DeepSeek generates titles and summaries through independent modules. See [module setup](docs/self-hosting.md#choose-optional-processing-modules). Keep local values in `.env.local` (gitignored), validate with `pnpm env:check`, and inject them into commands with `pnpm exec varlock run -- <command>`. Plain shell exports also work. A `.env.local` file alone does not configure the running CLI.

## Run locally

Use the [self-hosting guide](docs/self-hosting.md) for provider and browser settings. From a checkout, replace `node fonoteka/dist/cli.js` in its examples with `node apps/cli/dist/cli.js` after building, or use the build-and-run shortcut:

```sh
mise x pnpm@11.3.0 -- pnpm cli --help
mise x pnpm@11.3.0 -- pnpm cli searchNotes --query family --limit 5
```

For browser development, run the CLI's `serve` command on port 3000 and `pnpm --filter @fonoteka/web dev` through your process manager. Agents on this machine use the Pinch skill to start, reuse, and stop development servers.

The Vite server proxies `/browser` and `/api/auth` to the local CLI. Sign in with an account on that server; the setup link `serve` prints creates the first one. Leave `FONOTEKA_WEB_URL` unset for local development, or set it to proxy to an existing server through Tailscale Serve. The local HTTP development path does not prove production HTTPS microphone recording works.

## Try the API without provider keys

```sh
mise x pnpm@11.3.0 -- pnpm turbo run build
mise x pnpm@11.3.0 -- ./scripts/demo.sh
```

The demo uses a temporary vault, a generated WAV, and a mock provider. It exercises device authentication, capture, duplicate upload handling, processing, and search. It removes its temporary data and stops its processes on exit. This is synthetic API evidence; it does not exercise a physical device or browser microphone.

## Check changes

```sh
mise x pnpm@11.3.0 -- pnpm check
mise x pnpm@11.3.0 -- pnpm test
mise x pnpm@11.3.0 -- pnpm turbo run check test build
```

The final command is the required readiness gate. `pnpm check` validates release versions, the lockfile, environment declarations, types, lint, and formatting. `pnpm fix` applies formatting and safe lint fixes. Pre-commit hooks run checks and tests; fix failures without bypassing hooks or weakening rules.

Exercise the actual interface when changing user behavior. A passing build does not verify browser interaction, installed artifacts, or deployed behavior.

## Releases

Follow [.changeset/README.md](.changeset/README.md). User-visible changes use a Changeset for `@fonoteka/cli`, the self-host release unit. Internal refactors, tests, CI, and contributor documentation that preserve behavior may use the explicit `skip changeset` PR label. Internal workspace packages are not separately released.

## Layout

| Path | Package | Role |
| --- | --- | --- |
| `packages/capability` | `@fonoteka/capability` | Contracts and the CLI, HTTP, and MCP projections |
| `packages/core` | `@fonoteka/core` | Domain contracts, ports, handlers, lifecycle machines |
| `packages/vault` | `@fonoteka/vault` | Workspace SQLite storage |
| `packages/audio` | `@fonoteka/audio` | Local audio archive |
| `packages/transcribe` | `@fonoteka/transcribe` | OpenAI-compatible transcription, with optional language selection |
| `packages/classify` | `@fonoteka/classify` | OpenAI-compatible titles, summaries, and fixed-list tags; Jev tag classification |
| `apps/cli` | `@fonoteka/cli` | Self-host composition root |
| `apps/web` | `@fonoteka/web` | React notes browser, built with Vite |
| `apps/infra` | `@fonoteka/infra` | Alchemy Stack for the cloud offering |

## Upstream

Fonoteka is a vendored clone of `joelhooks/rat-stack` (remote `upstream`). Pull fixes with `git fetch upstream` and cherry-pick; Fonoteka's changes to upstream packages are listed in `.brain/decisions.md`.

[README](README.md) · [Self-hosting](docs/self-hosting.md)
