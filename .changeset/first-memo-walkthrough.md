---
"@fonoteka/cli": patch
---

An open note now shows its transcript as soon as processing finishes, instead of staying on "Transcribing…" until you leave the page. A malformed `FONOTEKA_TRANSCRIBER_LANGUAGES` now says what it expects: two-letter codes separated by commas, such as `en,pl`. The setup link greets the first admin instead of saying they were invited, and an invitation for one address fills in that address and locks it. The server no longer logs Better Auth's "Base URL could not be determined" warning when `FONOTEKA_WEB_URL` is unset; Fonoteka takes the address from each request then. The Compose file has a health check, so `docker compose up -d --wait` fails when Fonoteka cannot start.
