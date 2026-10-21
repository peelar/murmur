---
"@murmur/cli": minor
---

Separate Jev tag classification from optional LLM title and summary generation. A Jev key can enable tags without any LLM credentials or requests. Each module is enabled by its own nonblank API key and disabled when that key is absent or blank. Summaries work without a taxonomy. Notes without generated titles display Recording until transcription arrives, then a truncated transcript title.

Rename MURMUR_CLASSIFIER_* settings to MURMUR_SUMMARIZER_* to retain generated titles and summaries. The text-model tag fallback is removed; only Jev selects tags. Existing notes and generated text are preserved.
