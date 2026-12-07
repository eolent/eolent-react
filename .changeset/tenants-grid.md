---
"@eolent/tenants": minor
---

The tenants list is a `DataGrid`: the state filter moved into the header of its column, a "Created" column sorts the list, and the sort and the state are in the address as the API names them (`?sort=-createdAt&filter[status]=suspended`; the older `?status=suspended` links no longer filter). The search by name or slug stays above the list. New texts `tenants.grid.*`; `tenants.filter.status` is gone.
