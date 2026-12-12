---
"@fonoteka/cli": minor
---

Murmur is now called Fonoteka, in the app and underneath it. Your notes, recordings, accounts, and device tokens carry over.

- Settings are named `FONOTEKA_*`. The `MURMUR_*` names still work for now, and the server log reminds you to rename them.
- The command is `fonoteka`, the release archive is `fonoteka-linux-x64.tar.gz`, and it unpacks to `fonoteka/`.
- The Compose service is `fonoteka` and its volume is `fonoteka-data`. The image is still `ghcr.io/peelar/murmur` and follows when the repository is renamed. **Before the first start with the new `compose.yaml`, copy your old volume into the new one**; [Upgrading from Murmur](https://github.com/peelar/murmur/blob/main/docs/self-hosting.md#upgrading-from-murmur) has the commands.
- The MCP server reports its name as `fonoteka`, and an export directory's hidden folder becomes `.fonoteka-export` on the next export.
- Each browser forgets which shared notes it had marked as new, once.
