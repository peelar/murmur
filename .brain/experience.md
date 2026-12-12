# Experience brief

Status: accepted by the owner (2026-12-09) as D-52. This replaces the screens, stack, and phases in [web-ui-plan.md](./web-ui-plan.md). The design language there (colour, type, shape, motion, voice) still holds.

## What Fonoteka is

A self-hosted home for voice notes. You record on a phone, a browser, or a recorder you built. Fonoteka keeps the audio, transcribes it, tags it, and holds it on your own server. A note is private to you or shared with the people in your workspace, and you can send a single note to someone who has no account.

It serves two kinds of note equally: a thought on a walk, and a memory worth keeping, such as something a child said.

## Who uses it

One person first, a household second. Each person records to their own private space or to the shared one, and listens to both. Admins manage people, tags, and every recorder; everyone manages their own recorders.

## Rules of the experience

1. A new note is private. Sharing is a choice.
2. Who can hear a note is one control with three levels: Only me, the workspace, anyone with the link.
3. The voice is never hidden. The player is always on screen while a note is open.
4. Recording never becomes homework. Nothing asks for a review; a new note carries a quiet mark until it is opened.
5. The web app is for browsing and listening first. Recording is one tap away.
6. Models write titles, transcripts, and tags. A person can correct the title and the tags, and the correction wins.
7. The interface is for people. Agents keep reading the vault over MCP and nothing about them appears on screen.

## Screens

| Screen | What it does |
| --- | --- |
| Timeline (home) | Every note you can hear, by day, newest first. A switch shows All, Private, or Shared. Each row shows the title, who recorded it, its length, its tags, and its audience. |
| Note | The player, then the transcript. On a phone the player docks at the bottom and stays while the transcript scrolls. Title and tags are editable. The audience control and Delete live here. |
| Record | A sheet over any screen. Stop gives a preview, then Keep, with the audience set to Only me and changeable there. |
| Shared link | A standalone page for one note: title, player, transcript. No navigation, no download, nothing else from the vault. |
| Settings | Account, recorders, and for admins people and tags. Each recorder has a default audience. |
| Sign in, welcome, reset | As they are today. |

Navigation is one top bar: the Fonoteka wordmark (home), search, and Record. The avatar opens a menu with Settings and Sign out.

## Finding a note

Search, tag filters, and a "recorded by" filter combine and live in the URL. Time is moved through by scrolling, with month headers and a jump-to-month picker. The weekly bar strip goes away. Related notes go away until the server stores real links.

## Notes arriving from a recorder

When a recorder starts sending, a row appears at the top of the timeline reading "Recorder · uploading…", then becomes the note. This needs the recorder to announce a capture before its audio has finished uploading. Making the upload itself faster is a separate hardware project.

## What the server needs

| Change | Why |
| --- | --- |
| `captureNote` defaults to `private` | Rule 1. Reverses the default in D-49. |
| A default audience per device | A recorder has no screen to ask on. |
| Share links: create, revoke, and read one note without a session | Sending a note to someone with no account. |
| Person-written title and tags, stored apart from model output | Rule 6. |
| A capture announcement | The "uploading…" row. |
| A "recorded by" filter on `listNotes` and `searchNotes` | Two or more people record. |

Each lands as a capability with its contract, handler, vault behaviour suite, and projections, with its own decision entry.

## How it is built

The browser client is rebuilt on Effect UI (`effect/ui`, `effect/ui/html`, `effect/ui/kit`), which replaces React, React Router, TanStack Query, and Base UI. The client calls the same `HttpApi` definitions the server builds from the contracts, so failures arrive typed. Tokens, fonts, CSS, and the pure view logic carry over.

Order of work, one draft pull request each:

1. Effect 4.2.1 (D-51).
2. This brief.
3. Browser tests of today's flows against a real `fonoteka serve`, written so the same tests judge the new client.
4. The contract-only `HttpApi` entry the browser can import.
5. The Effect UI client at parity with today's screens, in the new navigation.
6. The server changes above, each followed by its screen.
