---
"@eolent/shell": minor
"@eolent/parties": minor
"@eolent/invoicing": minor
---

The filters of a list are in the address. `useSearchState(defaults)` keeps the filters of a list page in the query string (`/invoices?status=draft&from=2026-01-01`): a filtered list can be linked, reloaded and left with Back, typing replaces the history entry, a filter at its default value is left out, and a record that opens keeps the filters. `Shell` takes an optional `search` and its `onNavigate` gets `{ replace }`; a host that gives neither keeps the filters as plain state. The companies, people, memberships and invoices lists use it and have a "Clear filters" button.
