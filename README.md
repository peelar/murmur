<div align="center">

# murmur

### Say it now. Find it later.

**A self-hosted home for spoken thoughts.** Record a thought on a walk or a memory worth keeping — murmur keeps the audio, writes it down, tags it, and lets you listen back anywhere on your tailnet.

[Self-hosting guide](docs/self-hosting.md) · [Architecture & Vision](VISION.md) · [Development](DEVELOPMENT.md) · [Releases](https://github.com/peelar/murmur/releases)

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/desktop-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/desktop-light.png" />
  <img alt="murmur timeline and note reader with waveform player and transcript" src="docs/screenshots/desktop-light.png" width="100%" />
</picture>

</div>

---

## Why murmur

Most voice memo apps are graveyards of `New Recording 47.m4a`. Most AI note apps trap your recordings in somebody else's cloud. murmur is built around four simple promises:

- **Never lose a capture.** Audio and metadata hit disk before any model runs. If transcription or tagging fails, your recording is still safely archived and ready to reprocess later.
- **Private by default, shared by choice.** Every new note starts private to you — admins included. Open a note and click **Share** whenever you want your household to hear it.
- **The voice stays first.** The waveform player stays on screen while you read the transcript, with scrubbable audio and 1x / 1.5x / 2x playback.
- **One server, your files.** One Node process, one data directory, one SQLite database per workspace. No external queue, no cloud lock-in.

---

## Inside the app

### Private by default, shared in one click

Browse by day, filter by audience, person, or tag, and search full transcripts. When you want to share a note with your household, open the **Share** menu right from the note header.

<p align="center">
  <img alt="Notion-style Share dropdown on a private note" src="docs/screenshots/desktop-share.png" width="100%" />
</p>

### Built for phones and late nights

The interface adapts automatically to system light and dark modes, and on mobile the audio player docks to the bottom of the screen so the voice stays reachable while scrolling long transcripts.

<table>
  <tr>
    <td width="50%" align="center">
      <img alt="murmur mobile timeline" src="docs/screenshots/mobile-timeline.png" width="320" />
      <br />
      <sub><b>Timeline on mobile</b> — one-row filters &amp; daily groups</sub>
    </td>
    <td width="50%" align="center">
      <img alt="murmur mobile note reader with docked audio player" src="docs/screenshots/mobile-note.png" width="320" />
      <br />
      <sub><b>Reading &amp; listening</b> — docked waveform player</sub>
    </td>
  </tr>
</table>

<details>
<summary>Preview dark mode on desktop</summary>
<br />
<img alt="murmur desktop in dark mode" src="docs/screenshots/desktop-dark.png" width="100%" />
</details>

---

## One contract, every surface

Every capability in murmur is defined once with Effect `Schema` and projected across every interface — nothing is bolted on or out of sync.

| Surface | What it's for |
| --- | --- |
| **Browser UI** | Browse by day, search transcripts, filter by person and tags, listen back, and record directly from your browser. |
| **Hardware & HTTP API** | Upload audio from custom recorders (like an ESP32 dictaphone) with idempotent capture keys and per-device tokens. Interactive `/docs` and `/openapi.json` included. |
| **MCP server** | Run `murmur mcp` over stdio so your AI agents can search and read your vault directly — while keeping the web UI purely for people. |
| **CLI** | Manage accounts, invitations, password resets, devices, reprocessing, and vault queries from the terminal. |

---

## Quick start

Run murmur on your own box with Docker (or grab the prebuilt Linux x64 tarball from [Releases](https://github.com/peelar/murmur/releases/latest)):

```sh
docker build -t murmur .

docker run -d --name murmur \
  -p 127.0.0.1:3000:3000 \
  -v murmur-data:/data \
  -e MURMUR_WEB_URL=https://murmur.your-tailnet.ts.net \
  -e MURMUR_TRANSCRIBER_URL=https://api.openai.com/v1 \
  -e MURMUR_TRANSCRIBER_API_KEY=your-api-key \
  -e MURMUR_TRANSCRIBER_MODEL=whisper-1 \
  murmur
```

Expose it over HTTPS on your tailnet for browser microphone access:

```sh
tailscale serve --bg http://127.0.0.1:3000
```

On first start, murmur prints a one-time setup link in the logs to create your admin account. From there, invite household members from **Settings → People** or connect a hardware recorder under **Settings → Devices**.

See the [self-hosting guide](docs/self-hosting.md) for local Whisper (`speaches` / `faster-whisper`), Tailscale Serve, and MCP agent setup.

---

## Optional AI modules

Source facts and derived data stay strictly separate. Every derivation is optional, pluggable, and versioned by model:

| Module | Configured by | Default provider |
| --- | --- | --- |
| **Transcription** | `MURMUR_TRANSCRIBER_URL` | Any OpenAI-compatible STT endpoint (local Whisper / Speaches or hosted) |
| **Tag classification** | `MURMUR_JEV_API_KEY` | Fixed-list tagging via Jev 1.14 (zero LLM calls) |
| **Titles & summaries** | `MURMUR_SUMMARIZER_API_KEY` | OpenAI-compatible chat model (default: DeepSeek V4.1 Flash) |

Leave any module unconfigured and murmur degrades gracefully — recordings still save, play back, and stay ready to process later.

---

<div align="center">

Built on [rat-stack](https://ratstack.sh) with Effect, Effect UI, XState, and SQLite.

[Self-hosting](docs/self-hosting.md) · [Vision](VISION.md) · [Development](DEVELOPMENT.md) · [Releases](https://github.com/peelar/murmur/releases) · [MIT License](LICENSE)

</div>
