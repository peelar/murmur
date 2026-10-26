---
"@murmur/cli": minor
---

Sign in with an email and password. The first `serve` prints a one-time link that creates the admin account; admins invite others from Settings with single-use links, and nobody can sign up without one. Notes are shared with everyone by default; tick "Only me" when keeping a recording, or use the lock on a note, to make it private. Everyone can register their own recorders from Settings. Admins invite and remove people, edit the workspace tags, and send one-time password reset links. The browser no longer uses Tailscale identity: `MURMUR_WEB_TOKEN` and `MURMUR_WEB_PROXY_ADDRESS` are gone. Tailscale Serve (or any TLS proxy) still provides HTTPS; set `MURMUR_WEB_URL` to its address. Session cookies are signed with `MURMUR_AUTH_SECRET`, or with a secret generated into the data directory.
