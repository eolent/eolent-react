---
"@eolent/shell": minor
"@eolent/web": minor
---

Several records at once. A list page takes `bulk`: rows are chosen, and then deleted, changed (one field gets one value) or, in the _Deleted_ view, restored, after a question that says how many, all of them or none; a refusal names every wrong record. `useBulkAccess` reads the permissions, and a delete of a soft-deleted entity offers _Undo_. An entity definition takes `"bulk": { "change": [...] }` (version 2), and `eolent-web screens` then writes it.
