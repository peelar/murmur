---
"@fonoteka/cli": patch
---

Whisper servers such as Speaches now spell dictionary words as written: Fonoteka sends the workspace dictionary as a Whisper prompt by default. `FONOTEKA_TRANSCRIBER_DICTIONARY` chooses how it is sent. **If your transcription model supports keyterms, such as Voxtral through OpenRouter, set `FONOTEKA_TRANSCRIBER_DICTIONARY=keyterms`** to keep the previous behaviour.
