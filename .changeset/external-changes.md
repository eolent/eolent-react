---
"@eolent/web": minor
"@eolent/shell": minor
---

A screen definition may set `externalChanges` (hub spec/api-conventions.md section 8, imported entities): the generated list and record page then say that changes made in the other application are not shown until they are loaded again. `ListPage` and `RecordSection` take `externalChanges`; the generated screens need this `@eolent/shell`.

A definition field may set `readOnly` (the API answers the value and takes none: it is listed and shown on the record, never on a form), and a definition may set `createdAt: false` for records without that column (no _Created_ column). The imported entities of the command line use both.

`listFilters: false` says that the list operation takes no filters, so no section of those records is put under a record they refer to (the section would filter the list by it).
