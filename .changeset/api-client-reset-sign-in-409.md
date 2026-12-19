---
"@eolent/api-client": patch
---

The description of the platform (`openapi/platform.v1.json`, and the copy of the whole sample description `openapi/v1.json` it is taken from) declares the `409` answer of the sign-in reset (`identityUsersResetSignIn`) and names its codes: `Identity.Users.ResetSelf`, `Identity.Users.ResetDisabled`, `Identity.Roles.LastAdministrator` and `Identity.Users.EmailTaken`. The generated types follow; nothing else changed. The sample application's copy and types change the same way and are never published.
