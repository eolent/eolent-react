---
"@eolent/web": minor
---

A screen definition may set `sameRecordAs`: the entities of the module whose records include these, under the same id. The sections of the entities that refer to one of them are then put under this entity's record too (the lines of a sale under the order that is that sale). `eolent db import` writes it for records over several tables.
