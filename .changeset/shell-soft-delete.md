---
"@eolent/shell": minor
---

Soft delete in the shell (hub ADR 0039): the `remove` action of a `RecordSection` takes `undo` (a toast with _Undo_ for a caller who may restore, no question first), `RecordSection` takes `notFound`, and `useSoftDeleteAccess`, `useDeletedScope`, `DeletedScopeFilter`, `useDeletedRows`, `DeletedRecordNotice` and `findDeleted` build the _Deleted_ view of a list, the _Restore_ and _Purge_ buttons of its rows and the notice of a deleted record opened by its address. The texts (`shell.deleted.*`) are in all twelve languages.
