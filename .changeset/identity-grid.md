---
"@eolent/identity": minor
---

The users and roles lists are a `DataGrid`. Users: the state filter moved into the header of its column, a "Created" column sorts the list, and the sort and the state are in the address as the API names them (`?sort=-createdAt&filter[status]=disabled`; the older `?status=disabled` links no longer filter); the search by name or e-mail stays above the list. Roles: a "Created" column sorts the list (the roles declare no filter). New texts `identity.field.createdAt` and `identity.grid.*`; `identity.filter.status` is gone.
