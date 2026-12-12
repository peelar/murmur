---
"@fonoteka/cli": minor
---

Search forgives typos, missing Polish letters, and other word endings: "kupa" finds "kupę", and "budzet" finds "budżecie". Notes with the words as typed come first. Each result shows the passage that matched with the words highlighted, results keep their relevance order instead of being regrouped by month, and the list says "Searching…" instead of going blank while it looks. The API, CLI, and MCP `searchNotes` results gain an `excerpt` field.
