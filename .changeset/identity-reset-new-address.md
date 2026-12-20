---
"@eolent/identity": minor
---

The optional new address of _Reset sign-in_ is offered to a caller who holds `Identity.Users.ResetSignIn.NewAddress`, not to one who holds both `Identity.Roles.Grant` and `Identity.Users.AssignRoles`. The server decides; the field is a convenience, not protection. The roles screens list the new permission from the API, with no change.
