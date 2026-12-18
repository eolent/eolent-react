---
"@eolent/shell": minor
"@eolent/core": minor
"@eolent/web": minor
---

The screens of own records (hub ADR 0034). `@eolent/shell` has `OwnerScopeFilter` and `useOwnerScope` (the _Mine_ and _All_ choice of a list, kept in the address) and `OwnerSelect` (the department select of a form), with English and Czech texts. `@eolent/core` reads an optional `userId` of `GET /api/v1/me/access` (the caller's own user record). `@eolent/web` reads an `owner` block in an entity definition (`rule`, `readAllPermission`, `writeAllPermission`) and writes the owner column, the _Mine_ and _All_ choice for a person who holds ReadAll, the owner read-only on a person-owned record and a department picker in the forms of a department-owned entity, with a shared `owners.tsx` and tests; an entity without the block is written as before.
