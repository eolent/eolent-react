---
"@eolent/identity": minor
---

The Identity screens gain the roles: the list, a new role, the detail at `/roles/<id>` (rename with the version precondition, delete after a question), and the grid of permissions built from the catalogue (a tick is a grant and an untick a removal, one call each, applied at once and put back when the backend refuses; the tenant administrator role is shown with everything ticked and cannot be changed). Removals answer 204 with no body: the screens now tell a removal that went through from a refused one by the call's own result.
