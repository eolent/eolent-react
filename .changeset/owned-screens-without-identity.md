---
"@eolent/web": patch
---

The screens of an owned entity (`--owned person` or `department`) type-check in a host without the identity module. `owners.tsx` no longer asks the typed client for the identity module's reads; where the host has none, a row shows the id of its owner and no department is offered. The reads are typed by the kit's own description of the platform operations. Known limit: in a host without `GET /api/v1/me/departments` a department-owned record cannot be created on the screen.
