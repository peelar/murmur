---
"@murmur/cli": patch
---

Whisper servers such as Speaches now spell dictionary words as written: set `MURMUR_TRANSCRIBER_DICTIONARY=prompt` to send the workspace dictionary as a Whisper prompt instead of `keyterms[]`, which Whisper ignores. The Docker Compose install sets it for you.
