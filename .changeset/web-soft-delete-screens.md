---
"@eolent/web": patch
---

The question before the removal of a soft-deleted record now says that it can be restored for a limited time and that Undo is offered. New command `eolent-web soft-delete --definition <file>`: brings the screens of an entity whose delete became soft after they were written (`eolent entity soft-delete`) to that soft delete, instead of leaving them saying that the record is deleted for good. Remove in the section of a soft-deleted child offers _Undo_ too.
