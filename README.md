# murmur

A vault for spoken thoughts. A client records a voice note and sends the audio; the server stores it, transcribes it, adds a title, summary, and tags. Read the vault back over HTTP or MCP.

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
export MURMUR_CLASSIFIER_TAGS='[{"name":"Family","description":"My parents and grandparents"}]'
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

Open `/` in your browser to browse notes, search transcripts, and play recordings. To capture a note, choose **Record**, allow microphone access, then stop. Listen back, then choose **Keep** to save it or **Discard**; saving opens the note while it is still being processed. A failed upload keeps the recording for retry with the same capture key; unsent recordings are held only in the open page. To remove a note and its recording, open it and choose the trash icon; it asks first, and deleting is permanent. Devices and MCP clients cannot delete. Set `MURMUR_WEB_TOKEN` in the server environment and put the browser behind Tailscale Serve. `MURMUR_WEB_PROXY_ADDRESS` must match the local proxy socket address (the Docker bridge gateway when containerized). The browser uses your Tailscale identity; it receives no device token. Device API requests still require bearer authentication. Microphone access requires HTTPS: enable Tailscale Serve HTTPS and set `MURMUR_WEB_URL` to that canonical address to redirect HTTP page visits. Browser uploads use the existing capture capability and produce 16 kHz mono PCM WAV files under the 32 MiB API limit. The API documentation remains at `/docs`.

Other surfaces: `pnpm cli mcp` serves the vault to an agent over stdio; `pnpm cli searchNotes --query tomato --limit 5` is the same capability on the command line.

## Classify notes with Jev

[Jev](https://docs.typesafe.ai/primitives/noul) uses TypeSafe's System One API. Configure tags with descriptions in the server environment:

```sh
export MURMUR_JEV_URL=https://api.typesafe.ai/v1
export MURMUR_JEV_API_KEY=your-typesafe-key
export MURMUR_JEV_TAGS='[{"name":"Family","description":"Notes about my mother, father and other relatives"},{"name":"Work","description":"Projects, colleagues and work tasks"}]'
pnpm cli serve
```

Murmur sends the transcript and one independent yes/no question per tag. A note can match several tags or none. Names become lowercase slugs (`Family` → `family`); names that normalize to the same slug are rejected. At most eight matches are stored, ranked by probability.

`MURMUR_JEV_MODEL` defaults to `jev-latest`. The resolved model version is saved with the classification. `MURMUR_JEV_THRESHOLD` defaults to `0.5`; only probabilities strictly above it match. Adjust this policy against your own notes. Tag definitions are loaded at startup and apply to newly processed notes; existing notes are unchanged.

With Jev alone, titles and summaries are empty. Configure `MURMUR_CLASSIFIER_URL` and its credentials as well to generate them; Jev replaces that model's tags with your configured taxonomy, and that model is shown the Jev tag list. Provider errors mark processing as failed while preserving the recording and transcript. The transcript and tag descriptions are sent to the configured external provider.

## Transcribe in the languages you speak

By default the speech provider detects each note's language. On short clips that can guess wrong, and a wrong guess does not just mislabel the note: Whisper then writes its best attempt in that language, so a short English note can come out as Polish text. Set `MURMUR_TRANSCRIBER_LANGUAGES` to the languages you speak, as comma-separated two-letter codes:

```sh
export MURMUR_TRANSCRIBER_LANGUAGES=en,pl
```

- One code fixes the language for every note and costs nothing extra.
- Several codes make Murmur transcribe each note once per language and keep the transcript the model is most confident in, weighted by how long each segment lasts. Ties go to the language listed first. Processing takes up to about as many times longer as you list languages (9 to 12 second clips took 1.2 times as long with two), and the saved language is the chosen one. This needs a provider that returns per-segment `avg_logprob` (Whisper-based servers such as Speaches and OpenAI do); without it the note fails with a message that says what to change.
- Unset keeps provider detection, as before. A malformed list stops startup with a configuration error.

On the three clips measured while building this, the right language scored clearly higher every time, including a short English clip that detection called Polish. That is a small sample, so check it against your own notes.

## Choose tags from a fixed list

The OpenAI-compatible classifier writes a title and a summary, and files each note only under tags you define. Set `MURMUR_CLASSIFIER_TAGS` to a JSON array of `{"name", "description"}` objects, the same shape as `MURMUR_JEV_TAGS`. The model is shown the list and told to choose none when nothing fits. Anything it returns that is not on the list is discarded, so a note never carries a tag you did not define. Tag names must normalize to distinct nonempty slugs.

**Without tags, classification does not run.** If `MURMUR_CLASSIFIER_URL` is set and no tags are configured, Murmur logs one warning at startup and leaves new notes with their transcripts only. A malformed tag list stops startup with a configuration error instead. Tag definitions are loaded at startup and apply to newly processed notes; existing notes are unchanged. The transcript and tag descriptions are sent to the configured provider. Any OpenAI-compatible endpoint works, including OpenRouter (`https://openrouter.ai/api/v1`, model `typesafe/jev-router`).

## Layout

| Path | Package | Role |
| --- | --- | --- |
| `packages/capability` | `@murmur/capability` | Contracts and the CLI, HTTP, and MCP projections |
| `packages/core` | `@murmur/core` | Domain contracts, ports, handlers, lifecycle machines |
| `packages/vault` | `@murmur/vault` | Workspace SQLite storage |
| `packages/audio` | `@murmur/audio` | Local audio archive |
| `packages/transcribe` | `@murmur/transcribe` | OpenAI-compatible transcription, with optional language selection |
| `packages/classify` | `@murmur/classify` | OpenAI-compatible titles, summaries, and fixed-list tags; Jev tag classification |
| `apps/cli` | `@murmur/cli` | Self-host composition root |
| `apps/infra` | `@murmur/infra` | Alchemy Stack for the cloud offering |

## Upstream

murmur is a vendored clone of `joelhooks/rat-stack` (remote `upstream`). Pull fixes with `git fetch upstream` and cherry-pick; murmur's changes to upstream packages are listed in `.brain/decisions.md`.

## License

MIT
