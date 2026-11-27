# Plan: the screens of the platform modules (R7, R8, R10)

Status: proposed 2026-11-27. Items R7 (users and roles), R8 (tenants) and R10 (the audit log viewer) of the implementation plan; step 7 of the stranger test ("find the audit entry of the ticket creation") has no screen today, and the administrator of an application manages people and permissions with `curl`. This plan is reviewed and merged before any screen is written (working rule: plans are Markdown documents in a pull request).

## Goal

A person who administers an Eolent application does it in the browser: invites a user, disables one, creates a role, decides which permissions the role holds, gives a user a role, and finds out who did what. A host operator creates a tenant, suspends it and invites its administrator. Every generated application has these screens from the first start, without a command to run, and each one appears only for a person who holds the permission (the same rule as every other screen).

## What exists and what is missing

- The backend has all of it, with permissions and an audit trail: `identity` (users, roles, grants, the permission catalogue), `tenants`, `audit`; they are in every generated host. Their operations are in the golden description that this repository already holds (`packages/api-client/openapi/v1.json`, from the `minimal` sample of eolent-dotnet): `/api/v1/users`, `/roles`, `/roles/{id}/grants`, `/permissions`, `/tenants`, `/audit-logs`.
- The kit has the pattern: `@eolent/parties` is the frontend module of the Parties backend module (routes, menu entries, create actions, searches, messages in English and Czech, a client provider, tests with a fake client). The shell has the lists, forms, validation, record addresses, unsaved-changes guard, toasts, questions (`useAsk`) and the permission-aware controls that the Parties screens use.
- Missing: the three packages, their wiring into the web template of eolent-dotnet, and the browser proof.

## Decisions (made here, change by editing this file)

1. **One package per backend module**, as ADR 0004 and `@eolent/parties` do: `@eolent/identity` (users and roles), `@eolent/tenants`, `@eolent/audit`. Each exports `<name>Module()` (routes, menu, create actions, permissions), `<name>Messages` (English and Czech), a client provider and the page components, so an application can register the module, or build its own page from the parts. Versions are in lockstep with the other kit packages.
2. **Types come from the description this repository already has.** The three packages use the default `Client` of `@eolent/api-client` (typed from `openapi/v1.json`): the operations they call are the kernel modules' own, the same in every host. The **contract** that makes this safe is a check, not a hope: the CI job that generates an application and runs `eolent web sync` compares the platform operations of the application's own description (paths under `/api/v1/users`, `/roles`, `/permissions`, `/tenants`, `/audit-logs`: the methods, parameters, request and response schemas) with the same part of `packages/api-client/openapi/v1.json`, and fails when they differ. The web template builds a second, default-typed client from the same options for the platform packages (`createClient(options)`), next to the application's own `AppClient`; no cast is needed.
3. **By default in the web template, not generated code.** The platform screens are the same in every application and a bug fixed in the kit should reach the applications with a version bump, so they are packages the template depends on and registers (`web/src/modules/index.ts`), unlike the entity screens, which are the application's own and are written by `entity add --ui`. The application can still replace one: it registers its own route with the same path first, or does not register the module. There is no `eolent web add-platform` command.
4. **The menu**: a group **Administration** with *Users*, *Roles* and *Audit log* (each only with its `Read` permission) and a group **Host** with *Tenants* (only with `Tenants.Tenants.Read`, which only host principals hold). The groups and the order are the kit's menu groups; an application that has a menu of its own keeps it, these entries are added.
5. **The same conventions as the generated screens**, so nobody learns a second way: the open record is in the address (`/users/<id>`), the list is keyset-paged with "load more", a change sends `If-Match` from the loaded record (a stale version shows the kit's stale notice and offers to reload), a create sends an `Idempotency-Key`, the fields are validated in the browser by the kit's rules before the call and the backend's refusal is mapped to the field (`pointer`), the form warns about unsaved changes, every button that the permission list does not allow is **not rendered** (the host refuses the call anyway), a destructive action asks first (`useAsk`), texts come from the module's messages in English and Czech, errors are shown with the backend's localized message and its `traceId`.
6. **A role's permissions are edited as the catalogue**, not as free text: the grid is built from `GET /permissions` (grouped by module, then by the group each permission has as its parent), a tick is a grant (`POST /roles/{id}/grants`) and an untick a removal (`DELETE .../grants/{permission}`), each applied at once with a toast and undone on failure. The tenant administrator role holds everything, cannot be changed or deleted (the backend says so with `isAdministrator`), and is shown read-only with that explanation. A person who may grant but cannot read the catalogue (it needs `Identity.Roles.Read`) sees no grid: the grid needs what it shows.
7. **A user's roles** are a list of the roles with a tick for each (`PUT`/`DELETE /users/{id}/roles/{roleId}`). A person with `AssignRoles` but without `Roles.Read` sees the role count and no names (the user resource carries ids only); the screen says why.
8. **The tenant id is shown and can be copied.** Creating a tenant creates the row in the application; the identity provider must also put that id into the tokens of the tenant's people (for the reference provider: `add-tenant.sh`). The create form and the detail page therefore show the tenant id with a *Copy* button, and one sentence that says what the provider needs. Nothing more: the provider is outside the kit's reach.
9. **The audit viewer is read-only and generic.** The list shows time, who (actor type and id, and the person the action was taken on behalf of), kind, outcome, operation, and the resource (type and id), newest first, with the filters the API declares (`occurredAt` from and to, `outcome`, `kind`, `operation`, `resource.type`, `resource.id`, `actor.id`, `traceId`). The detail shows every field and the change set as a table (property, old value, new value), with the values the backend sends; a property the backend redacts (a password-like name, or one the entity lists as sensitive) has `redacted: true` and no values, and the table says "changed (value not recorded)". A resource id of a type the application has a route for is a link; otherwise it is text.
10. **Not in this plan**: host operators and host roles (`/api/v1/host/...`, the screens of the people who run the installation: a later item with the tenant switcher), user profile pictures, an invitation e-mail (the backend does not send one: the screen says that the person signs in with the e-mail address that was invited), bulk actions, export of the audit log, a timeline per record.

## The screens

| Route | Who sees it | Read | What it does | API |
|---|---|---|---|---|
| `/users`, `/users/:id` | `Identity.Users.Read` | list (status filter: invited, active, disabled), the status as a badge, last sign-in | *Invite* (`Identity.Users.Invite`): e-mail and display name; detail: edit the display name (`Identity.Users.Update`), *Disable* and *Enable* (`Identity.Users.Disable`, asks first), the roles of the user (`Identity.Users.AssignRoles`) | `GET/POST /users`, `GET/PATCH /users/{id}`, `POST /users/{id}/actions/disable|enable`, `PUT/DELETE /users/{id}/roles/{roleId}`, `GET /roles` |
| `/roles`, `/roles/:id` | `Identity.Roles.Read` | list; detail with the permission grid | *New role* (`Identity.Roles.Create`): name and description; edit (`Identity.Roles.Update`); *Delete* (`Identity.Roles.Delete`, asks first, not for the administrator role); the grid (`Identity.Roles.Grant`) | `GET/POST /roles`, `GET/PATCH/DELETE /roles/{id}`, `POST /roles/{id}/grants`, `DELETE /roles/{id}/grants/{permission}`, `GET /permissions` |
| `/tenants`, `/tenants/:id` | `Tenants.Tenants.Read` | list (status filter), detail with the id and its copy button | *New tenant* (`Tenants.Tenants.Create`): slug, name, the first administrator's e-mail; rename (`Tenants.Tenants.Update`); *Suspend* and *Reactivate* (`Tenants.Tenants.Suspend`, asks first, says what it does to the people of the tenant); *Invite an administrator* (`Identity.TenantAdministrators.Invite`) | `GET/POST /tenants`, `GET/PATCH /tenants/{id}`, `POST /tenants/{id}/actions/suspend|reactivate`, `POST /tenants/{id}/administrators` |
| `/audit-logs`, `/audit-logs/:id` | `Audit.AuditLogs.Read` | list with the filters of decision 9; detail with the change set | none (read-only) | `GET /audit-logs`, `GET /audit-logs/{id}` |

The routes carry the record id like every generated screen, so a link to a user or an audit entry can be sent to a colleague and survives a reload. The "Go to" palette finds users by name or e-mail, roles by name and tenants by name or slug (searches registered like Parties').

## Tests

- **Per package, Vitest with jsdom and a fake client** (as `parties.test.tsx`): the list renders and pages; a person without the permission sees no menu entry, no route and no button (and a test per button); every call carries what the contract requires (`If-Match`, `Idempotency-Key`, the body); a refusal (`400` with a pointer, `403`, `412`, `428`) is shown at the field or as a problem alert with its trace id; a destructive action does nothing until it is confirmed; Czech and English both render; a missing client provider is a loud error, not an empty page.
- **The grid** gets the most: tick and untick, a failure undoes the tick, the administrator role is read-only, a person who may grant but not read the catalogue sees the explanation.
- **The contract check** of decision 2, in the web job.
- **The browser proof** (eolent-dotnet `build/web-browser`, the GL1d job, against a generated application and the reference identity provider): the administrator signs in, opens *Users*, invites `user@acme.test`, opens *Roles*, creates *Ticket reader* and ticks the read permissions of the tickets (the module the proof's application has), gives the invited user the role, opens *Audit log* and finds the entries of what was just done (the user's creation, the role's creation, the grants, the assignment) by filtering on the operation; then the invited user signs in and sees *Tickets* but neither *Users* nor *Roles* nor *Audit log*, and opening `/users` by address shows the "not permitted" page and not a list. A host operator signs in and creates a tenant through *Tenants*, and the id shown is the id the API created.

## Pull requests, in order

Each is small, has its tests, and is merged before the next starts; ReviewBot rounds as usual.

| # | Repository | What |
|---|---|---|
| P0 | eolent-react | this plan |
| P1 | eolent-react | `@eolent/identity`, users: the list, invite, the detail, disable and enable, the roles of a user; messages; tests |
| P2 | eolent-react | `@eolent/identity`, roles: the list, create, edit, delete, the permission grid; tests |
| P3 | eolent-react | `@eolent/tenants` |
| P4 | eolent-react | `@eolent/audit` |
| P5 | eolent-dotnet | the web template depends on and registers the three packages with the default-typed client and their messages; `check-web-template.sh` and `check-compose.sh` pack and install them and check that the menu has the entries; the contract check of decision 2; the tutorial's part 5 and the stability table say what exists |
| P6 | eolent-dotnet | the browser proof described above |

P5 needs the packages of P1 to P4 on `main` of eolent-react, because the template's checks pack the kit from there; until then the template is not touched. Each of P1 to P4 also adds its package to the packing check of this repository (`pnpm check:packages`) and to the build of the sample application only when the sample would use it (it does not).

## Open questions (with the default taken)

1. Should *Users* show a person's e-mail to someone who has only `Identity.Users.Read`? *Default: yes*; the backend sends it to that permission, and an e-mail address is how a person is invited and found.
2. Should the audit list's actor be shown as a name? The entry carries an id only. *Default: the id, and a link to the user's page when the viewer may read users*; a lookup per row is not worth its cost in this item.
3. What a suspension does is in the specification (`spec/tenancy.md`): the tenant keeps its data, its users get `403 Eolent.TenantSuspended` on tenant-scoped operations, and a host principal can reactivate it. The confirmation says exactly that, in one sentence. *Default: as written.*

## As built

Filled in as the pull requests merge.
