---
"@eolent/web": minor
---

Definition version 2 takes `softDelete` (hub ADR 0039): the generated screens of a soft-deleted entity offer _Undo_ after a removal to a person who may restore, a _Deleted_ view with _Restore_ and _Purge_ to a holder of either permission, and a notice for a deleted record opened by its address. An entity without the flag is unchanged.
