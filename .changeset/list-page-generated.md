---
"@eolent/web": minor
"@eolent/shell": minor
---

The list screens that `entity add --ui` writes are `ListPage`s (list page plan L1e): `useListPage` with the declared sort and filters, the columns, the create button in the empty state, the open record and the create dialog, instead of their own composition. A screen written before keeps its code until it is moved (the `update-screens` skill). `ListPage` takes `empty.action`, a create button shown beside the "nothing yet" text only.
