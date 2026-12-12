---
"@eolent/shell": patch
---

The menu marks the most specific entry as current: an entry for `/approvals` is no longer highlighted on `/approvals/delegations` when another entry matches that path better (the longest matching entry address wins). A nested route with no entry of its own still keeps its parent entry current.
