---
"@fonoteka/cli": patch
---

Signing in works on every address the server is reached on when `FONOTEKA_WEB_URL` is unset. Before, only the first address used after a restart could sign in, and the others got "Fonoteka's server didn't answer". Sign-in errors now say when the address was refused or there were too many attempts.
