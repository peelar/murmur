---
"@fonoteka/cli": minor
---

Admins can keep a dictionary of names and words that transcripts should spell exactly as written, such as a child's name. Open Dictionary from the account menu and write one term per line. Fonoteka sends the terms to the transcription model as `keyterms`, so choose a model that supports them (on OpenRouter, for example `mistralai/voxtral-mini-transcribe-3-0`). Reprocess a note to apply the dictionary to it. When the speech provider refuses a request, the note's failure now includes the provider's reason.
