# Self-hosting Murmur

Run Murmur on your own server, connect a speech provider, then use the browser through Tailscale. Recordings and the vault database live in your data directory. Audio goes to your configured speech provider; transcripts and tag descriptions go to your classifier if you enable one. Both providers can run locally.

## Install

### Linux release

You need Linux x64 compatible with Ubuntu 24.04 and Node.js `>=24.18.0`. Download `murmur-linux-x64.tar.gz` and its checksum from [Releases](https://github.com/peelar/murmur/releases). In the download directory:

```sh
sha256sum -c murmur-linux-x64.tar.gz.sha256
tar -xzf murmur-linux-x64.tar.gz
node murmur/dist/cli.js --help
```

The archive includes the application, browser assets, and production dependencies. Run the commands below from the directory where you extracted it.

### Docker

Build from a checkout of this repository:

```sh
docker build -t murmur .
```

After choosing your providers below, start a container with their configuration:

```sh
docker run -d --name murmur \
  -p 127.0.0.1:3000:3000 \
  -v murmur-data:/data \
  -e MURMUR_TRANSCRIBER_URL \
  -e MURMUR_TRANSCRIBER_API_KEY \
  -e MURMUR_TRANSCRIBER_MODEL \
  murmur
```

Pass additional settings with `-e VARIABLE_NAME`. To run CLI commands in the container, replace `node murmur/dist/cli.js` below with `docker exec -it murmur node dist/cli.js`. Container configuration changes require recreating the container with the same data volume.

## Connect a speech provider

Use an OpenAI-compatible speech-to-text endpoint, such as a local Whisper server or a hosted provider. Set its base URL, credentials if required, and model:

```sh
export MURMUR_TRANSCRIBER_URL=https://api.openai.com/v1
export MURMUR_TRANSCRIBER_API_KEY=your-api-key
export MURMUR_TRANSCRIBER_MODEL=whisper-1
```

For a release install, start the server in the same shell:

```sh
export MURMUR_DATA_DIR=/path/to/your/murmur-data
node murmur/dist/cli.js serve --port 3000
```

The server listens on loopback by default. Stop it before changing configuration, then restart it with the new settings. The Docker image starts the server itself.

Without a transcriber, recordings remain saved in the `captured` state. They can be processed when you restart the server with a provider configured, subject to the startup limit described under [Current limits](#current-limits).

## Open the browser

The browser uses your Tailscale identity. It needs Tailscale Serve with HTTPS and a device token held by the server. It does not store that token in your browser.

1. Issue a token using the same data directory and workspace as the server:

   ```sh
   node murmur/dist/cli.js issueDeviceToken --name "Murmur browser"
   ```

   Confirm the prompt and save the token; it is shown only once.

2. Set the browser configuration in the server environment:

   ```sh
   export MURMUR_WEB_TOKEN=your-browser-device-token
   export MURMUR_WEB_URL=https://your-server.your-tailnet.ts.net
   export MURMUR_WEB_PROXY_ADDRESS=127.0.0.1
   ```

   Use your server's actual Tailscale HTTPS address. The proxy address must match the socket peer seen by Murmur. With Docker, use the container network's bridge gateway address, which you can inspect with:

   ```sh
   docker inspect murmur --format '{{range .NetworkSettings.Networks}}{{.Gateway}}{{end}}'
   ```

3. Restart Murmur with those settings. For Docker, pass them with `-e` when recreating the container.
4. Configure Tailscale Serve on the host to proxy to the local server:

   ```sh
   tailscale serve --bg http://127.0.0.1:3000
   ```

5. Open your Tailscale HTTPS address. Microphone recording requires HTTPS.

Choose **Record**, allow microphone access, then stop and preview. **Keep** saves the recording and opens its note while processing continues. **Discard** removes the unsent recording. A failed upload keeps the recording available for retry. Unsent recordings live only in the open page; download one before leaving if you want to keep it without uploading.

To delete a saved note and its recording, open it and choose the trash icon. Murmur asks for confirmation. Deletion is permanent.

## Choose optional processing modules

[`.env.schema`](../.env.schema) declares the Varlock settings and defaults. Tag classification and title/summary generation are separate modules. Keep credentials in gitignored `.env.local`.

| Module | Switch | Default | Provider |
| --- | --- | --- | --- |
| Tag classification | `MURMUR_JEV_ENABLED` | `true`, active only with a Jev key | Jev 1.14 through the System One API |
| Titles and summaries | `MURMUR_SUMMARIZER_ENABLED` | `false`, requires its own key when enabled | DeepSeek V4.1 Flash through the chat API |

### Jev tags without LLM summaries

Add only your OpenRouter key to `.env.local`:

```dotenv
MURMUR_JEV_API_KEY=your-openrouter-key
```

Varlock supplies `MURMUR_JEV_ENABLED=true`, `MURMUR_JEV_URL=https://openrouter.ai/api/v1`, and `MURMUR_JEV_MODEL=typesafe/jev-1.14`. Leave `MURMUR_SUMMARIZER_ENABLED=false`. This setup makes no LLM requests.

Open **Tags**, add names and descriptions, and choose **Save**. Jev selects from this list. Empty lists skip tagging. Before transcription, a note's title is **Recording**. Once the transcript arrives, the client uses its opening sentence, truncated to 80 characters at a word boundary, as the title. It does not store a generated title or summary.

### Add generated titles and summaries

Enable the second module explicitly and supply its key:

```dotenv
MURMUR_SUMMARIZER_ENABLED=true
MURMUR_SUMMARIZER_API_KEY=your-openrouter-key
```

Its defaults are `MURMUR_SUMMARIZER_URL=https://openrouter.ai/api/v1` and `MURMUR_SUMMARIZER_MODEL=deepseek/deepseek-v4.1-flash`. It receives the transcript and returns only a title and summary. It never generates or changes tags. A tag list is not required for this module.

You can use either module alone, both, or neither. Set `MURMUR_JEV_ENABLED=false` to stop tag requests while keeping its key configured. Set `MURMUR_SUMMARIZER_ENABLED=false` to stop LLM requests while keeping its key configured. With both disabled, notes retain transcripts and use the client title fallback.

### Load settings with Varlock

Keep speech and browser settings in the same local file. Validate and run after building:

```sh
mise x pnpm@11.3.0 -- pnpm env:check
mise x pnpm@11.3.0 -- pnpm exec varlock run -- node apps/cli/dist/cli.js serve
```

A `.env.local` file alone does not configure the CLI; `varlock run` injects local values and schema defaults. Release archives can use exported variables or Docker `--env-file`. Each module also has these built-in defaults for direct environment deployments. Restart or recreate the server after changing module settings. Saving tags needs no restart.

### Existing installations

`MURMUR_CLASSIFIER_*` is no longer read. To keep generated text, rename its URL, key, and model variables to `MURMUR_SUMMARIZER_*` and add `MURMUR_SUMMARIZER_ENABLED=true`. There is no text-model tag fallback: classification belongs exclusively to Jev. To stop generating text, leave the summarizer disabled and retain only the Jev key.

For a direct TypeSafe account, override `MURMUR_JEV_URL=https://api.typesafe.ai/v1`, `MURMUR_JEV_MODEL=jev-latest`, and the Jev key. Both supported Jev endpoints use typed [System One decisions](https://openrouter.ai/docs/guides/community/jev). Neither uses Jev Router.

Jev saves matches strictly above `MURMUR_JEV_THRESHOLD` (default `0.5`), ranked by probability, up to eight tags. Adjust the threshold against your own notes. The classifier receives the transcript and tag descriptions; the summarizer receives only the transcript. Their model identifiers are saved with each result. Existing notes are not reprocessed when modules change.

## Transcribe in the languages you speak

Speech providers can guess the wrong language on short recordings. Set the languages you use as comma-separated two-letter codes:

```sh
export MURMUR_TRANSCRIBER_LANGUAGES=en,pl
```

- One code fixes the language for every note.
- Several codes transcribe each note once per language and keep the result with the highest confidence. This takes longer and may cost more. Your provider must return per-segment `avg_logprob` confidence scores; otherwise use one code or leave the setting unset.
- Unset lets the provider detect the language.

Restart the server after changing the list. A malformed list prevents startup.

## Speech filtering and empty transcripts

Some compatible providers, including Speaches, accept `MURMUR_TRANSCRIBER_VAD_FILTER=false` to disable voice activity filtering. Use this when the provider discards audible speech as silence. Unset preserves the provider default and sends no extra field; providers that do not support `vad_filter` should leave it unset. Disabling the filter makes the provider process the full recording. A completed empty result appears as “No speech was recognized in this recording.”

With speech filtering disabled, Whisper can invent words during silence. The homelab uses this setting because its detector discarded a verified spoken ESP32 recording; leave the setting unset when the provider's detector works well for your microphone.

After changing provider settings and restarting the server, an operator can rebuild a finished note from its original audio:

```sh
node murmur/dist/cli.js reprocessNote --noteId NOTE_ID --yes
```

For Docker, run the command in a separate container so it does not share the running server's memory allowance:

```sh
docker compose run --rm --no-deps murmur reprocessNote --noteId NOTE_ID --yes
```

Use the same data directory, workspace, and provider settings as the server. The command waits for processing to finish, keeps the capture and audio unchanged, and replaces its transcript and reruns the enabled processing modules. It refuses active notes and requires explicit approval.

## How tags are applied

Jev classifies against your configured tag list. Tags outside that list are discarded. Names become lowercase slugs (`Family` → `family`), and each name must produce a distinct, nonempty slug.

Open **Tags** to add tags, edit descriptions, reorder them, or remove them. Each tag needs a distinct name (up to 32 characters) and a description (up to 280 characters); a workspace can have up to 24 tags. These are product limits, not measured provider limits. Saved tags keep their colours when reordered. To change a name, remove the tag and add a new one. Removing a tag leaves existing notes and their tags intact. Removing every tag turns classification off.

Tags live in the workspace vault and apply when classification starts. Saving does not reprocess existing notes. A Jev key and enabled classification module are required for tags. The old `MURMUR_CLASSIFIER_TAGS` and `MURMUR_JEV_TAGS` settings are no longer read; recreate those lists in the browser after upgrading.

You can also replace the list from the operator CLI:

```sh
node murmur/dist/cli.js setTaxonomy --tags '[{"name":"Family","description":"Stories about relatives"}]'
```

The tag editor is available to the authenticated owner through the browser and operator CLI. Devices and MCP can read the list but cannot change it.

## Send audio from a device

Issue a separate token for each client:

```sh
node murmur/dist/cli.js issueDeviceToken --name "kitchen dictaphone"
```

Send 16 kHz mono 16-bit PCM WAV, up to 32 MiB. Save a capture key and reuse it when retrying the same recording, so a retry does not create a second note:

```sh
CAPTURE_KEY=$(uuidgen)
curl -X POST "http://127.0.0.1:3000/notes?idempotencyKey=$CAPTURE_KEY&contentType=audio%2Fwav&recordedAt=$(date +%s)000" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: audio/wav" \
  --data-binary @memo.wav
```

Set `TOKEN` to the issued token. For a remote client, use your server's HTTPS address. Device API requests require bearer authentication; devices cannot delete notes. API documentation is served at `/docs`, with the schema at `/openapi.json`.

## Connect an agent

Configure your MCP client to launch this command over stdio on the server:

```sh
node /absolute/path/to/murmur/dist/cli.js mcp
```

Give the process the same `MURMUR_DATA_DIR`, `MURMUR_WORKSPACE`, and provider settings as the server. Use an absolute data path so the client's working directory does not select a different vault. MCP is a local operator connection and needs no device token. It can read and capture notes; it cannot delete them.

You can also search from the command line:

```sh
node murmur/dist/cli.js searchNotes --query "family" --limit 5
node murmur/dist/cli.js --help
```

## Data and backups

`MURMUR_DATA_DIR` defaults to `./data`. Each workspace has a SQLite database and an audio directory under `workspaces/<workspaceId>/`. `MURMUR_WORKSPACE` defaults to `default`; keep it consistent across the server and operator commands.

Stop Murmur before copying the whole data directory for a backup. Docker stores it in the `murmur-data` volume used above. Keep the database and recordings together when restoring.

## Current limits

Failed processing leaves the recording stored. Automatic retries are not available; operators can use `reprocessNote` for a ready or failed note. Startup resumes at most 100 unfinished notes in the configured workspace. The browser loads up to 1,000 notes.

Note linking, Obsidian export, and a hosted cloud offering are planned.

[README](../README.md) · [Development](../DEVELOPMENT.md)
