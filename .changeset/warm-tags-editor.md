---
"@murmur/cli": minor
---

Add a Tags page to manage the workspace taxonomy without restarting. Tags are stored in the vault, keep their colours when reordered, and are used by both classifiers for new notes. Empty lists turn classification off. Existing note tags are preserved.

The server no longer reads MURMUR_CLASSIFIER_TAGS or MURMUR_JEV_TAGS. After upgrading, recreate those lists through the Tags page or the setTaxonomy CLI command.
