---
"@eolent/shell": minor
"@eolent/identity": patch
"@eolent/tenants": patch
---

`useGridQuery` takes `searchable: true` for a list whose operation takes a search `q`: the search is kept in the address beside the sort and the filters (`?q=...`, typing replaces the history entry), `search` and `onSearchChange` feed the search box, `apiQuery` goes into the `query` option of the call, and `key`, `filtered` and `clear` cover it. The users and tenants lists use it instead of their own `useSearchState({ q })`; their addresses are unchanged.
