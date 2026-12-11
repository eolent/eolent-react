---
"@eolent/api-client": patch
---

The report of the mapping, `GET /api/v1/group-mapping` (host permission `Identity.GroupMapping.Read`): the groups tokens carried in the last 90 days with the roles they map to, the groups nothing maps, the tokens without the groups claim and, where grants come from an external source, when each row was last allowed. The operation is part of the platform description (`openapi/platform.v1.json`).
