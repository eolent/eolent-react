---
"@eolent/api-client": patch
"@eolent/identity": patch
---

The description of the platform (`openapi/platform.v1.json`, and the copy of the whole sample description `openapi/v1.json` it is taken from) follows the built-in Everyone role (hub ADR 0038): the role response carries the required boolean `isEveryone` next to `isAdministrator`, and the texts of the role operations say that the administrator role and the Everyone role cannot be changed or deleted. The generated types follow. The roles screen of `@eolent/identity` shows Everyone as a read-only role with its permissions (no edit, delete or tick), and the roles a user can be given do not offer it. The sample application's copy and types change the same way and are never published.
