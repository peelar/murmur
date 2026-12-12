# Web client plan

Status: superseded by [experience.md](./experience.md) (D-52) for screens, stack, and phases. The design language below still holds.

## Who it is for

Families and people who keep moments: a child's first sentence, a grandparent's story, a thought on a walk. The app should feel calm, warm, and unhurried. It is not a dashboard. Nothing competes with the person's own words and voice.

## Principles

1. Every line of text has a job: content, metadata, or an action. No taglines, no filler empty-state prose, no marketing voice.
2. The note is the hero. Chrome recedes; the transcript and the voice come forward.
3. Warmth comes from material, type, colour, and motion, not from words or illustrations.
4. Calm motion: slow, eased, never bouncy. Respect `prefers-reduced-motion`.
5. Legible for every age: large reading size, AA contrast or better, 44 px tap targets.
6. Phone and desktop are both first-class. Phone is the default mental model; desktop gets more room, not more features.
7. One contract, every surface. The client only calls capability projections under `/browser`.

## Design language

### Material and colour

Warm paper by day, warm dusk by night. Tokens are CSS custom properties using `light-dark()`, with `color-scheme: light dark` following the system.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--paper` | warm off-white (≈ `#F7F3EC`) | deep warm brown-grey (≈ `#1E1B18`) | page |
| `--paper-raised` | slightly lighter | slightly lighter | sheets, popovers |
| `--paper-sunk` | slightly darker | slightly darker | player well, inputs |
| `--ink` | soft near-black brown (≈ `#2B2622`) | warm off-white | primary text |
| `--ink-soft` | ≈ 65% ink | ≈ 70% ink | metadata |
| `--ink-faint` | ≈ 40% ink | ≈ 45% ink | axis, dividers |
| `--accent` | clay (≈ `#B5654A`) | lighter clay | record, focus, primary action |
| `--line` | hairline on paper | hairline on dusk | borders, rules |

Tag palette: eight natural hues, each with `--tag-N-solid` (dots, lines), `--tag-N-wash` (badge background), `--tag-N-ink` (badge text). Hues: sage, clay, ochre, dusk blue, rose, moss, plum, sand. Colour follows the tag's position in `FONOTEKA_JEV_TAGS`, so it never shifts when counts change. Tags outside the configured set use the neutral tag. Values are tuned in both modes and checked for AA on their wash.

No pure white, no pure black, no saturated blue, no gradients, no glassmorphism. Shadows are soft and warm-tinted, used only for floating layers.

### Type

| Role | Family | Notes |
| --- | --- | --- |
| Titles, transcript | Newsreader (variable, OFL) | Humane serif with optical sizes; transcript at 19–20 px, line-height 1.6, ~65ch |
| Interface, metadata | Atkinson Hyperlegible Next (variable, OFL) | Designed for legibility across ages and low vision |
| Numbers | Atkinson tabular figures | Durations, times, counts |

Fonts are self-hosted from `@fontsource-variable/*` packages (CSP stays `'self'`). Base UI size is 17 px. Dates read like a person: "This morning, 8:12", "Yesterday, 19:40", "Sunday 12 October", "12 October 2025".

### Shape, space, motion

- Radius: 8 px for boxes that hold content (`--radius-surface`: note rows, the player, menus, dialogs, toasts, sheets) and for text inputs; full pill for controls such as tags, filters, and the record button (D-63).
- Spacing on a 4 px grid with generous gaps; one column of reading at a time.
- Motion tokens: `--ease-calm` (`cubic-bezier(0.25, 0.1, 0.25, 1)`), 200 ms for state, 320 ms for sheets and route changes. Opacity and small translate only. Reduced motion disables translation.
- Icons: Phosphor, `light` weight, never alone where a word is clearer.

### Voice

UI nouns: "notes", "tags", "record". Verbs are plain: Record, Stop, Keep, Discard, Copy. Errors say what happened and what to do, in one sentence, without blame.

## Architecture

### Location

New workspace package `apps/web` (`@fonoteka/web`): React 19 + Vite. It builds to `apps/web/dist` with a Vite manifest. `apps/cli` serves those files; it depends on `@fonoteka/web` only for its build output. Contract types are imported with `import type` from `@fonoteka/core/contracts`, so no server code reaches the bundle (`no-browser-server-imports` covers `apps/web/src/**`). The current `apps/cli/src/client` is deleted, except `wav.ts` and its test, which move to `apps/web`.

### Stack

| Concern | Choice |
| --- | --- |
| Build | Vite, `@vitejs/plugin-react` |
| UI | React 19, React DOM |
| Primitives | `@base-ui/react` — behaviour and accessibility only; every visual is ours |
| Styling | CSS Modules plus a global `tokens.css`; components style Base UI state attributes (`[data-open]`, `[data-highlighted]`, `[data-pressed]`) |
| Data | TanStack Query (`useInfiniteQuery` for pages, `refetchInterval` while a note is processing) |
| Routing | React Router, hash routes: `#/`, `#/n/:id`; filters in the query string |
| Scales | `d3-scale`, `d3-time` for the timeline axis only; marks are our own SVG |
| Icons | `@phosphor-icons/react` |
| Fonts | `@fontsource-variable/newsreader`, `@fontsource-variable/atkinson-hyperlegible-next` |
| Tests | Vitest, `@testing-library/react`, `fast-check` for pure logic |

All versions exact (owner sign-off; recorded in D-27).

### Source layout

```
apps/web/src/
  main.tsx            app root, QueryClient, router
  api/                one fetch boundary (`request`), typed calls per capability, query keys
  design/             tokens.css, fonts.css, reset.css
  components/         our Base UI-based components (below)
  field/              exploration view
  note/               detail view
  record/             recorder sheet, wav encoding, level meter
  lib/                pure functions: titles, dates, day groups, tag colours, timeline layout, waveform peaks
```

### Our components (Base UI underneath)

| Component | Base UI part | Notes |
| --- | --- | --- |
| `Button`, `IconButton` | `Button` | quiet, primary (clay), and record variants |
| `TagChip` | `Toggle` | coloured wash; pressed state = active filter |
| `TagFilter` | `ToggleGroup` | rail on desktop, horizontal scroller on phone |
| `Sheet` | `Dialog` | bottom sheet on phone, centred panel on desktop |
| `Popover` | `Popover` | tag descriptions, overflow actions |
| `Preview` | `PreviewCard` | timeline dot hover on desktop; tap opens the note on phone |
| `Tooltip` | `Tooltip` | icon-button labels only |
| `SearchField` | `Input` | with clear button; `/` focuses |
| `SpeedControl` | `ToggleGroup` | 1×, 1.5×, 2× |
| `Scrubber` | `Slider` | waveform-backed seek |
| `ScrollArea` | `ScrollArea` | tag rail and related list |
| `Toast` | `Toast` | "Note saved", recoverable errors |
| `Skeleton` | — | soft pulsing blocks, no spinners |

Each component lives with its CSS Module and a short behaviour test (keyboard, focus, ARIA) where it adds logic beyond Base UI.

## Screens

### Field (exploration) — `#/`

Desktop (≥ 960 px):

```
Fonoteka                  [ Search ]                            ( ● Record )

 Tags              │  family   ·  · ●──·    ·  ·  ·     ·
 ● family     42   │  kids       ·  │ ·  ·  ·  │  · ·
 ● kids       31   │  walks         ●       ·  ·
 ● walks       9   │  none   ·        ·
 ○ none        3   │         June     July     August    September   October
                   │ ──────────────────────────────────────────────────────
                   │  This morning
                   │  Ola's first full sentence            ● ●   0:48   8:12
                   │  She said "more blueberries please"…
                   │  Yesterday
                   │  …
```

Phone:

```
Fonoteka            ⌕    ( ● )
● family  ● kids  ● walks  →
▁▂▅▃▁▂▇▃▂▁▁▃▅▂▁    Jun – Oct
This morning
Ola's first full sentence
● ●  0:48 · 8:12
```

- Tag river (desktop): time on x, one lane per tag in configured order, an untagged lane last. A note is a soft dot in each lane it belongs to, joined by a faint vertical stem; shared tags read as co-occurrence. Hover lifts the stem and shows a `Preview` (title, date, duration). Drag on the axis selects a range; Escape clears it. Laid out by a pure `layoutRiver(notes, tags, range, width)` function.
- Week strip (phone): one bar per week, height by count; tap or drag sets the range. Same filter state as the river.
- Tag filter: tags with counts; several selected = notes with all of them. The popover on a tag shows its configured description.
- List: grouped by day under human dates. Row = title, summary line when present, tag dots, duration, time. A small state mark appears only for processing or failed notes. Infinite scroll by keyset cursor.
- Search, tags, and range combine and live in the URL. Back keeps scroll position and filters.
- Empty vault: "No notes" and the Record button. No illustration, no prose.

### Detail — `#/n/:id`

Desktop:

```
←                                                             ‹   ›
Sunday 12 October, 8:12 · 0:48 · Kitchen
Ola's first full sentence
Summary, when the classifier wrote one.

  ▶   ▁▃▅▇▅▃▂▁▂▄▆▇▆▄▂▁▁▃▅▆▅▃▂▁   0:12 / 0:48        1×  1.5×  2×

Transcript                                       Copy │ ● family ● kids
She said "more blueberries please" and then         │
looked at us like she'd always known how.           │ Related
                                                     │ Grandma's porridge  ● family
                                                     │ Park, first steps   ● kids
```

Phone: one column — header, transcript, tags, related. The player docks at the bottom, above the safe area, and stays while the transcript scrolls.

- Title fallback: classifier title, else the transcript's first sentence (≤ 80 chars), else the date. Jev alone writes no title, so this path is normal.
- Waveform: peaks computed once from the downloaded WAV (`computePeaks`), drawn as soft rounded bars; played part in ink, rest in faint ink. Tap or drag to seek. Space toggles playback.
- Processing: while state is not `ready` or `failed`, a quiet line shows the current step ("Transcribing…") and the query polls every 3 s. On `failed`: the failure reason and that the recording is kept. A retry button arrives with `reprocessNote`.
- Related: up to five notes sharing the most tags, showing which tags are shared. Client-computed from loaded notes in phase 1, `noteNeighbors` from phase 3.
- Prev/next in time; `j`/`k`, Escape back to Field.
- Device shown by name when known.

### Record — sheet on any screen

- Record button: clay pill in the top bar; on phone a round button in the top bar.
- Sheet: a single breathing circle whose scale follows the microphone level, elapsed time beneath it, then Stop. After stopping: preview player, Keep (sends) and Discard. Sending keeps the idempotency key on retry (D-26 unchanged).
- After Keep, a toast "Note saved"; the new note appears at the top of the list in its processing state.
- Microphone denied or HTTPS missing: one sentence saying how to allow it.

## Data layer

- `api/request.ts` is the only `fetch` (one `globalFetch` diagnostic escape, as today). It maps 401 and HTTP failures to named client errors with the server's message.
- Query keys: `["notes", filters]`, `["note", id]`, `["audio", id]`, `["tags"]`, `["neighbors", id]`.
- Pages of 100 for the river; the list shares the same infinite query. The river shows only what is loaded and offers "Load earlier" at the left edge; at hundreds of notes a year this is two or three pages.
- Audio: fetched on first play into an object URL, revoked on unmount.

## Backend work (capabilities, all surfaces)

| Phase | Capability or change | Why |
| --- | --- | --- |
| 2 | `listTags`: configured tags (name, description, order) plus count and last use for every tag in use | rail, colours, descriptions |
| 2 | `listNotes` input: optional `tags` (all-of) and `recordedFrom` / `recordedTo`; index `note_tags(tag, note_id)`; query-plan evidence | server-side filters |
| 2 | `durationMs` on `NoteSchema`, read from the WAV header at capture; backfill migration | durations everywhere |
| 2 | Note summary projection for lists (no transcript body; first sentence only) | lighter pages |
| 3 | `noteNeighbors` with shared-tag edges written at `linking` (D-14), bounded neighbour count | related notes |
| later | `reprocessNote` | retry on failed notes |

Each lands with contract, handler, vault behaviour suite, and HTTP + browser projection.

## Serving and security

- `web-assets.ts` reads `apps/web/dist/.vite/manifest.json` at startup. `index.html` keeps `cache-control: no-store`; hashed assets get `public, max-age=31536000, immutable`.
- CSP gains `font-src 'self'` and `img-src 'self' data:`. Keep `style-src 'self'`; React sets inline styles through the CSSOM, which CSP allows. If a Base UI part injects a `<style>` element, use its CSP nonce support rather than `'unsafe-inline'`.
- Everything else from D-24 and D-26 is unchanged: trusted proxy, Tailscale identity, server-held token, same-origin writes.

## Local development

- `pnpm --filter @fonoteka/web dev` runs Vite with a proxy for `/browser` and `/api/auth` to a local `fonoteka serve` on 127.0.0.1. Sign in with an account on that server (the setup link `serve` prints creates the first one); see D-34.
- A seed script captures a few sample WAVs into a local `data/` vault so the river has something to show.

## Quality

- Lint: add `ultracite/oxlint/react` for `apps/web/**` (tightening only). All repo rules apply, including no comments.
- Types: `apps/web/tsconfig.json` with DOM libs and `jsx: react-jsx`, strict, under the Effect plugin like the rest.
- Tests:
  - Property tests (`fast-check`) for `titleOf`, `groupByDay`, `tagColour`, `layoutRiver` (every note has one dot per tag, stems connect only its own dots, x is monotonic in time), and `computePeaks`.
  - Component tests for the record flow state, filter URL round-trip, and processing-poll stop.
  - Existing `serve.test.ts` updated to assert the manifest assets are served with the right headers and CSP.
- Manual pass on phone Safari and desktop Chrome, light and dark, with reduced motion on.

## Phases

1. **Foundation** — `apps/web` package, tokens, fonts, our components, serving from the manifest, recorder sheet, Field list with client-side tag and search filters, Detail with plain player. Remove `apps/cli/src/client`. Uses existing capabilities only. Done when: every current feature works on phone and desktop, in both colour schemes, and the gate passes.
2. **Shape of the vault** — `listTags`, `listNotes` filters, `durationMs`, list projection; then the tag river (desktop) and week strip (phone).
3. **Relationships and voice** — `noteNeighbors`; related notes from the server; waveform scrubber, speed control, keyboard shortcuts.
4. **Polish** — motion pass, empty and error states review, accessibility audit (screen reader, zoom 200%), performance check on a mid-range phone.

## Decisions to record

- **D-27 Browser client on React, Vite, and Base UI.** Supersedes D-23's "no framework, dependency, or build service". Lists exact dependency pins. Reverse when the client shrinks back to read-only viewing.
- **D-28 Tag colours follow configured order.** Eight-hue natural palette; unknown tags neutral. Reverse when tags become workspace data with their own colour field.

## Open questions

1. Is "notes" the right noun for families, or should the UI say "moments" while the API keeps `notes`?
2. Should device names be shown (useful when several family members record), and who names devices today?
