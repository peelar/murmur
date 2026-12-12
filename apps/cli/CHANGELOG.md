# @fonoteka/cli

## 0.3.0

### Minor Changes

- 8c980ab: Rebuild the notes browser (Field and Detail views, waveform player, tag timeline), add the approval-gated `deleteNote` and `listTaxonomy` capabilities, record note duration and device name, and make the OpenAI-compatible classifier choose only from tags set in `MURMUR_CLASSIFIER_TAGS`. Classification no longer runs without a tag list.
- 34ed1e6: Delete a note from the browser: the note page has a Delete action that asks first, then removes the note and its recording. Devices and MCP clients still cannot delete. A note that no longer exists now says so instead of a generic error.
- 4838cd6: Separate Jev tag classification from optional LLM title and summary generation. A Jev key can enable tags without any LLM credentials or requests. Each module is enabled by its own nonblank API key and disabled when that key is absent or blank. Summaries work without a taxonomy. Notes without generated titles display Recording until transcription arrives, then a truncated transcript title.

  Rename `MURMUR_CLASSIFIER_*` settings to `MURMUR_SUMMARIZER_*` to retain generated titles and summaries. The text-model tag fallback is removed; only Jev selects tags. Existing notes and generated text are preserved.

- a9918a3: Allow speech filtering to be configured for compatible transcription providers. Add an approved operator command to reprocess finished notes from their original audio. Show a completed empty transcript as unrecognized speech rather than waiting indefinitely.
- 34ed1e6: Add `MURMUR_TRANSCRIBER_LANGUAGES` so Whisper cannot save a short English note as Polish text: list the languages you speak and Murmur keeps the transcript that fits best. Send every log line to stderr so command output on stdout stays valid JSON.
- 4c13456: Add a Tags page to manage the workspace taxonomy without restarting. Tags are stored in the vault, keep their colours when reordered, and are used by both classifiers for new notes. Empty lists turn classification off. Existing note tags are preserved.

  The server no longer reads MURMUR_CLASSIFIER_TAGS or MURMUR_JEV_TAGS. After upgrading, recreate those lists through the Tags page or the setTaxonomy CLI command.

### Patch Changes

- e7f8de4: Default Jev tag decisions to typesafe/jev-1.14 and text generation to deepseek/deepseek-v4.1-flash. Provider URLs remain opt-in. Declare these defaults in the Varlock schema and document loading local credentials with varlock run. Clarify that Jev owns final tags when enabled, while the text model supplies titles and summaries.
- a9918a3: Keep the open notes list refreshed so recordings submitted by external devices appear without a page reload.
- 843d8b2: Align the notes list and detail view using one shared page layout, with tag filters on the right on desktop.
- 2d4bd23: Remove the desktop tag timeline above the notes list. Tag filters, note browsing, and the phone weekly strip remain available.

## 0.2.0

### Minor Changes

- 31d5f09: Record, preview, download, and upload microphone notes as WAV from the HTTPS browser, retaining the capture key for safe retries.
- 75b2a9d: Classify notes against a configured Jev tag taxonomy, optionally retaining titles and summaries from the existing text classifier.
- 36e46e8: Browse and search notes, read transcripts, and play recordings through a Tailscale-authenticated browser without exposing device credentials.

### Patch Changes

- 7679143: Add versioned GitHub releases with a Linux self-host package and checksums.
- 8e7e64d: Document the private CPU transcription deployment and Tailscale operator access.
- c7b4e14: Refresh installed workspace metadata after version bumps so release automation passes the repository hooks.
