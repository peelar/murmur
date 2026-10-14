# murmur

A headless vault for spoken thoughts. A client records a voice note and sends the audio; the server stores it, transcribes it, adds a title, summary, and tags. Read the vault back over HTTP or MCP.

- Self-hosted first: one process, one data directory, one SQLite file per workspace.
- Cloud-ready: every provider sits behind a port, so a Cloudflare offering (Durable Objects, R2, Workers AI) deploys through Alchemy without forking the domain.
- First client: an ESP32 dictaphone. Second: your agent, over MCP.

Built on [rat-stack](https://ratstack.sh): Effect `4.0.0`, XState `6.0.0-alpha.65`, Alchemy `2.0.0-beta.83`, and a lint/type fence that makes the easy path the right one.

Note linking, export, automatic retries, and the Cloudflare offering are planned. Failed notes remain stored, but there is no reprocessing command yet. Startup resumes at most 100 unfinished notes in the configured workspace.

## Read first

| File | What it holds |
| --- | --- |
| [VISION.md](./VISION.md) | Why murmur exists and what it keeps sacred |
| [AGENTS.md](./AGENTS.md) | Repo law: stack, commands, fence, architecture |
| [.brain/spec.md](./.brain/spec.md) | Capabilities, ports, data model, milestones |
| [.brain/decisions.md](./.brain/decisions.md) | Every decision and what would reverse it |

## See it work (no API keys)

```sh
pnpm install
./scripts/demo.sh
```

The demo builds the CLI, starts a mock OpenAI-compatible provider, mints a device token, uploads a WAV the way a device would, and searches for what was "said". Expect: a 401 without the token, a `captured` note on upload, a no-op on replay, and a `ready` note with transcript, title, and tags a second later.

## Run it for real

Node `>=24.18.0` and pnpm `11.3.0`.

```sh
pnpm install
pnpm turbo run build
export MURMUR_TRANSCRIBER_URL=https://api.openai.com/v1   # any OpenAI-compatible STT endpoint
export MURMUR_TRANSCRIBER_API_KEY=sk-...
export MURMUR_CLASSIFIER_URL=https://api.openai.com/v1    # or http://localhost:11434/v1 for Ollama
export MURMUR_CLASSIFIER_API_KEY=sk-...
pnpm cli issueDeviceToken --name "kitchen dictaphone"      # prints the token once
pnpm cli serve --host 0.0.0.0 --port 3000                  # REST, /openapi.json, /docs
```

Or with Docker:

```sh
docker build -t murmur .
docker run -d -p 3000:3000 -v murmur-data:/data -e MURMUR_TRANSCRIBER_URL=... murmur
docker exec <container> node dist/cli.js issueDeviceToken --name "kitchen dictaphone"
```

A device uploads with one request:

```sh
curl -X POST "http://HOST:3000/notes?idempotencyKey=$(uuidgen)&contentType=audio%2Fwav&recordedAt=$(date +%s)000" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: audio/wav" --data-binary @memo.wav
```

Audio is 16 kHz mono 16-bit PCM WAV. Without a transcriber, notes stay `captured` and are processed the next time `serve` starts with one configured. Put a reverse proxy with TLS in front before exposing the port beyond your LAN.

Other surfaces: `pnpm cli mcp` serves the vault to an agent over stdio; `pnpm cli searchNotes --query tomato --limit 5` is the same capability on the command line.

## Layout

| Path | Package | Role |
| --- | --- | --- |
| `packages/capability` | `@murmur/capability` | Contracts and the CLI, HTTP, and MCP projections |
| `packages/core` | `@murmur/core` | Domain contracts, ports, handlers, lifecycle machines |
| `packages/vault` | `@murmur/vault` | Workspace SQLite storage |
| `packages/audio` | `@murmur/audio` | Local audio archive |
| `packages/transcribe` | `@murmur/transcribe` | OpenAI-compatible transcription |
| `packages/classify` | `@murmur/classify` | OpenAI-compatible titles, summaries, and tags |
| `apps/cli` | `@murmur/cli` | Self-host composition root |
| `apps/infra` | `@murmur/infra` | Alchemy Stack for the cloud offering |

## Upstream

murmur is a vendored clone of `joelhooks/rat-stack` (remote `upstream`). Pull fixes with `git fetch upstream` and cherry-pick; murmur's changes to upstream packages are listed in `.brain/decisions.md`.

## License

MIT
