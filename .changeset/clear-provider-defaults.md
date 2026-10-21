---
"@murmur/cli": patch
---

Default Jev tag decisions to typesafe/jev-1.14 and text generation to deepseek/deepseek-v4.1-flash. Provider URLs remain opt-in. Declare these defaults in the Varlock schema and document loading local credentials with varlock run. Clarify that Jev owns final tags when enabled, while the text model supplies titles and summaries.
