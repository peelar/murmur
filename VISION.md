# Vision

murmur is a vault for spoken thoughts. Press a button, say the thing, let go. The server keeps the audio, writes it down, names it, and connects it to what you said before. Any client can put a thought in or read the vault back.

## What it is

- **API-first.** A small browser client lets you record notes, read transcripts, and play recordings. HTTP, MCP, and the CLI expose the same capabilities. The first client is an ESP32 dictaphone; an agent reading the vault over MCP is the second.
- **Self-hosted first.** One process, one data directory, one SQLite file per workspace. No cloud account, no root database, no external queue.
- **Cloud-ready by construction.** Every provider sits behind a port in core. The cloud offering swaps Layers (Durable Object SQLite, R2, Workers AI) and adds tenancy through Alchemy. It never forks the domain.

## What we keep sacred

1. **A capture is never lost.** The audio is stored before any processing. A failing transcriber or model cannot reject a recording (D-5).
2. **Source facts and derived data stay separate.** Audio and device metadata are the record. Transcripts, tags, and links are derived, versioned by model, and rebuildable.
3. **Reads are bounded.** No request scans the whole vault.
4. **The vault is yours.** Data lives in files you own. An Obsidian export is a projection, not a lock-in path.

## How we build

murmur is a child of [rat-stack](https://ratstack.sh). We inherit its floor:

- Effect for typed work, failures, and services. Schema is the contract.
- One contract, every surface. Routes, tools, and commands are projections.
- Job-shaped ports in core; provider adapters in their own packages; apps choose at composition.
- Lifecycles are XState machines with Effect actors.
- The fence (lint, `@effect/tsgo` diagnostics, hooks) makes the easy path the right one. Debt only shrinks.

Where murmur differs from upstream, the decision log says why: [.brain/decisions.md](./.brain/decisions.md).

## Scope

In: capture, storage, transcription, light classification, linking, search, export, self-host packaging, a later Cloudflare offering.

Out for now: collaborative editing, real-time streaming transcription, mobile apps. Clients live outside this repo until one earns a place.

## Decision boundaries

- Safe by default: a new capability with tests, a new adapter behind an existing port, tightening the fence, docs and `.brain/` edits.
- Needs owner sign-off: dependency version changes, loosening the fence, a new port in core, anything that writes outside the data directory, any cloud deploy.
