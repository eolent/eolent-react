---
"@eolent/ui": minor
---

New: `DataGrid`, a table for lists that the server pages, sorts and filters (G1a of `docs/plans/data-grid.md`). It has sort buttons with `aria-sort` and multi-column sort, a filter row (text, select, date and number range), a columns menu and the open-row mark; it holds no data, so the caller passes the rows, the sort and the filter values and gets the changes back. It runs on TanStack Table (new runtime dependency of `@eolent/ui`, ADR 0005), and no TanStack type is in its interface.
