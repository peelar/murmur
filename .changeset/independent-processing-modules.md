---
"@murmur/cli": minor
---

Separate Jev tag classification from optional LLM title and summary generation. A Jev key can enable tags without any LLM credentials or requests. Add independent MURMUR_JEV_ENABLED and MURMUR_SUMMARIZER_ENABLED switches; summaries are off by default and work without a taxonomy when enabled. Notes without generated titles display Recording until transcription arrives, then a truncated transcript title.

Rename MURMUR_CLASSIFIER_* settings to MURMUR_SUMMARIZER_* and set MURMUR_SUMMARIZER_ENABLED=true to retain generated titles and summaries. The text-model tag fallback is removed; only Jev selects tags. Existing notes and generated text are preserved.
