# @murmur/cli

## 0.2.0

### Minor Changes

- 31d5f09: Record, preview, download, and upload microphone notes as WAV from the HTTPS browser, retaining the capture key for safe retries.
- 75b2a9d: Classify notes against a configured Jev tag taxonomy, optionally retaining titles and summaries from the existing text classifier.
- 36e46e8: Browse and search notes, read transcripts, and play recordings through a Tailscale-authenticated browser without exposing device credentials.

### Patch Changes

- 7679143: Add versioned GitHub releases with a Linux self-host package and checksums.
- 8e7e64d: Document the private CPU transcription deployment and Tailscale operator access.
- c7b4e14: Refresh installed workspace metadata after version bumps so release automation passes the repository hooks.
