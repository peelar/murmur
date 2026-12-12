---
"@fonoteka/cli": minor
---

Transcripts can be corrected automatically: after each transcription, an AI model rewrites misheard dictionary words in the grammatical form the sentence needs, so the dictionary only needs base forms such as "Ezra". Fonoteka keeps the correction only when nothing but dictionary words changed. Set `FONOTEKA_CORRECTOR_API_KEY` (and optionally `FONOTEKA_CORRECTOR_URL` and `FONOTEKA_CORRECTOR_MODEL`, default `google/gemini-3.6-flash`) to enable it; admins can switch it off on the Dictionary page. Notes now have a Re-transcribe button. A correction you typed stays when a note is re-transcribed: the note says a new transcript is ready, and you can compare it, use it, or keep yours.
