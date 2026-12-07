---
"@eolent/shell": patch
---

Two `useSearchState` hooks on one page (a search box and the filters of a `DataGrid`) no longer undo each other when both change in one event: the second change starts from what the first left in the address, so "Clear filters" clears the search and the column filters together.
