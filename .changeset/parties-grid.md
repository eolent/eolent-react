---
"@eolent/parties": minor
---

The companies, people and memberships lists are a `DataGrid`. Companies and people: the state filter moved into the header of its column (nothing chosen still shows the active ones), a "Created" column sorts the list, and the sort and the state are in the address as the API names them (`?sort=-createdAt&filter[status]=deactivated`; the older `?status=deactivated` links no longer filter); the search stays above the list. Memberships: a "Created" column sorts the list and the relationship is a filter in its column header; the company, the person and the whole history stay above the list. New texts `parties.grid.*` and `parties.field.createdAt`; `parties.filter.status` is gone.
