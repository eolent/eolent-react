---
"@eolent/identity": minor
---

The departments screens (own records, hub ADR 0034): `DepartmentsPage` registers `/departments` and `/departments/:id` (menu entry in the group Administration, order 82, `Identity.Departments.Read`; a create action with `Identity.Departments.Create`; a search for the "Go to" palette). The list is sorted by creation as the API declares; the detail renames (`Identity.Departments.Update`, a name that is taken, `Identity.Departments.NameTaken`, shows under the name field), deactivates (asks first) and reactivates a department, and lists its members with _Remove_ and a picker of the tenant's users to add one. English and Czech texts.
