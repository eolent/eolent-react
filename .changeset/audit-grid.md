---
"@eolent/audit": minor
"@eolent/ui": minor
---

The audit log list is a `DataGrid`: sort by time (newest first by default), a filter in the header of each column, and the sort and filters in the address as the API names them (`?sort=occurredAt&filter[outcome]=denied`; the older `?outcome=denied` links no longer filter). The record id and the trace id are columns now (hidden at first; the columns menu shows them). `DataGrid` range filters take `type: "datetime"` for a date and a time to the minute, and a column can start hidden (`initiallyHidden`).
