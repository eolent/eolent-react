---
"@eolent/identity": minor
"@eolent/api-client": minor
---

The users screen shows who is awaiting a move to a new identity provider: an _Awaiting move_ column and filter (`filter[awaitingMove]`) and the field on the open user. _Reset sign-in_ (`POST /api/v1/users/{userId}/actions/reset-sign-in`, permission `Identity.Users.ResetSignIn`, not offered for a disabled user) asks first and says plainly that whoever controls the e-mail address can then sign in as that person; a caller who holds `Identity.Roles.Grant` and `Identity.Users.AssignRoles` (the tenant administrator in practice) can type a new address, and a refusal (403 `Eolent.PermissionNotHeld`, 409 `Identity.Users.ResetSelf`, `Identity.Users.ResetDisabled`, `Identity.Roles.LastAdministrator`, `Identity.Users.EmailTaken`) is shown as the backend words it. English and Czech texts. In `@eolent/api-client`, an operation whose request body is optional now accepts `body` in its options (it was refused by the types).
