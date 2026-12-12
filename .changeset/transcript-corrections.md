---
"@fonoteka/cli": minor
---

Correct a note's transcript with the pencil button above it. The note and search use your correction; the model's text is kept, and asking for a new transcription replaces the correction. Only the note's author can correct it, or an admin when the note has no author. When an admin replaces a misheard word, the note offers to add the corrected word to the dictionary. If the transcription model doesn't support the dictionary, notes are now transcribed without it instead of failing.
