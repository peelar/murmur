---
"@murmur/cli": minor
---

Add `MURMUR_TRANSCRIBER_LANGUAGES` so Whisper cannot save a short English note as Polish text: list the languages you speak and Murmur keeps the transcript that fits best. Send every log line to stderr so command output on stdout stays valid JSON.
