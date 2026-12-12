# Vision

Fonoteka is a household's voice archive. Press a button, say the thing, let go. The server keeps the recording, writes it down, and names it, so that years later anyone in the house can find it and hear it again. It runs on a machine the household owns.

## Who it is for

One person first, a household second. Fonoteka serves two kinds of note equally: a thought on a walk, and a memory worth keeping, such as something a child said. Each person records to their own private space or to the shared one, and listens to both.

## What it is

- **An archive, not an inbox.** The recording is what you keep. The transcript exists so you can find the recording, and read it when you cannot listen. Fonoteka does not turn notes into tasks, reminders, or digests, and nothing asks for a review.
- **Self-hosted first.** One process, one data directory, one SQLite file per workspace. No cloud account, no root database, no external queue.
- **Any client can put a voice in.** The browser app records, browses, and plays. HTTP, MCP, and the CLI expose the same capabilities. A recorder you built is a first-class client: the first one is an ESP32 dictaphone. An agent reading the archive over MCP is another.
- **Cloud-ready by construction.** Every provider sits behind a port in core. The cloud offering swaps Layers (Durable Object SQLite, R2, Workers AI) and adds tenancy through Alchemy. It never forks the domain.

## What we keep sacred

1. **A capture is never lost.** The audio is stored before any processing. A failing transcriber or model cannot reject a recording (D-5).
2. **The voice is the record.** Audio and device metadata are source facts and never change. Transcripts, tags, and links are derived, versioned by model, and rebuildable when a better model arrives.
3. **Private means private.** A note is private until its author shares it. No other account can read it, admins included (D-49, D-55). The person who runs the server holds the files, and the docs say so plainly.
4. **Reads are bounded.** No request scans the whole vault.
5. **The vault is yours.** The vault is the store behind the archive: files you own, in formats that outlive Fonoteka. An Obsidian export is a projection, not a lock-in path.

## How we build

Fonoteka is a child of [rat-stack](https://ratstack.sh). We inherit its floor:

- Effect for typed work, failures, and services. Schema is the contract.
- One contract, every surface. Routes, tools, and commands are projections.
- Job-shaped ports in core; provider adapters in their own packages; apps choose at composition.
- Lifecycles are XState machines with Effect actors.
- The fence (lint, `@effect/tsgo` diagnostics, hooks) makes the easy path the right one. Debt only shrinks.

Where Fonoteka differs from upstream, the decision log says why: [.brain/decisions.md](./.brain/decisions.md).

## Scope

In: capture, storage, transcription, light classification, linking, search, sharing one note by link, bringing in recordings a household already has, bringing old notes back to be heard, export, self-host packaging, a later Cloudflare offering.

Out: turning notes into tasks, reminders, or digests; chat over the archive inside the app. An agent can do either over MCP without Fonoteka growing the feature (D-66).

Out for now: collaborative editing, real-time streaming transcription, mobile apps. Clients live outside this repo until one earns a place.

## Decision boundaries

- Safe by default: a new capability with tests, a new adapter behind an existing port, tightening the fence, docs and `.brain/` edits.
- Needs owner sign-off: dependency version changes, loosening the fence, a new port in core, anything that writes outside the data directory, any cloud deploy.
