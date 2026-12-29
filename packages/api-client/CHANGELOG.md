# @eolent/api-client

## 0.2.0-alpha.20

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.19

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.18

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.17

### Patch Changes

- Fixes 0.2.0-alpha.16: the names-only lookup of people moved from `GET /api/v1/people` to `GET /api/v1/user-lookup`, because the old path collided with the Parties module's `people` resource and a host with Identity and Parties could not start. The operation (`identityPeopleList`), the permission (`Identity.People.Read`) and the `{ id, displayName }` items are as before. The platform description (`openapi/platform.v1.json`, and the copy of the whole sample description `openapi/v1.json`) and the generated types follow. 0.2.0-alpha.16 stays published with the old path: use 0.2.0-alpha.17. The copy of the sample description also has the sample's `notes` module (soft delete with restore and purge), which the sample application does not use.

## 0.2.0-alpha.16

### Patch Changes

- The description of the platform (`openapi/platform.v1.json`, and the copy of the whole sample description `openapi/v1.json` it is taken from) holds the names-only lookup of people, `GET /api/v1/people` (`identityPeopleList`, permission `Identity.People.Read`, which every active user holds through the Everyone role): an id and a display name (null for a person with no name) for each active user of the tenant, searchable by `q`. The generated types follow. The sample application's copy and types change the same way and are never published.

## 0.2.0-alpha.15

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.14

### Patch Changes

- The description of the platform (`openapi/platform.v1.json`, and the copy of the whole sample description `openapi/v1.json` it is taken from) follows the new text of the sign-in reset (`identityUsersResetSignIn`), which names the permission `Identity.Users.ResetSignIn.NewAddress`. The generated types follow; nothing else changed. The sample application's copy and types change the same way and are never published.
- The description of the platform (`openapi/platform.v1.json`, and the copy of the whole sample description `openapi/v1.json` it is taken from) declares the `409` answer of the sign-in reset (`identityUsersResetSignIn`) and names its codes: `Identity.Users.ResetSelf`, `Identity.Users.ResetDisabled`, `Identity.Roles.LastAdministrator` and `Identity.Users.EmailTaken`. The generated types follow; nothing else changed. The sample application's copy and types change the same way and are never published.

## 0.2.0-alpha.13

### Minor Changes

- The descriptions follow eolent-dotnet main: the users list can be filtered by `awaitingMove` (`filter[awaitingMove]`), a user carries `awaitingMove`, and the platform description (`openapi/platform.v1.json`) holds the operation `identityUsersResetSignIn`, `POST /api/v1/users/{userId}/actions/reset-sign-in`. The descriptions of departments and of the own-records errors, and the owner columns as filters of the sample's lists, are in the generated types too. An operation whose request body is optional now accepts `body` in its options (it was refused by the types).

## 0.2.0-alpha.12

### Minor Changes

- The client sends and reads files: `client.upload(path, { path, file, name?, onProgress?, signal? })` sends one file as `multipart/form-data` (the part is named `file`, as the operation of a file on a record wants it) and reports progress through `XMLHttpRequest` when asked, and `client.download(path, { path })` reads a file with the bearer token that a plain link cannot carry and returns its bytes, media type and name. Both throw an `ApiError` for a refusal, and `dispositionName` reads the name of a `Content-Disposition` header.

- The OpenAPI copy of the sample and the generated types follow eolent-dotnet main again: the operations for files on a record (list, add, download, remove) are in the types.

## 0.2.0-alpha.11

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.10

### Minor Changes

- The description of the platform no longer lists as required a response property that a server leaves out when it has no value (hub `spec/api-conventions.md` section 4): the settings `value` and `updatedAt`, a job run's `tenantId`, `startedBy`, `startedAt`, `finishedAt`, `nextAttemptAt`, `error` and `traceparent`, a job's `displayName`, `description`, `schedule`, `nextOccurrenceAt` and `calendar`, a webhook delivery's `lastAttemptAt`, `nextAttemptAt`, `lastStatus` and `lastError`, and the group-mapping report's `tenantsWithoutRole`, `lastSeenAt`, `lastAllowedAt` and `externalGrants`. They keep `null` in their type. In the generated types they become optional (`startedAt?: string | null`): code that read one without a guard needs one. The answers of the servers did not change.

## 0.2.0-alpha.9

### Minor Changes

- The subpath `@eolent/api-client/erp` is removed (`createErpClient`, `ErpClient` and the generated `Erp*` types). It typed the sales-invoicing host of the Parties and Invoicing add-ons, which now live in their own repositories; an application that needs a client for its own description makes it with `createClientFor` and the types `openapi-typescript` generates for that description. Migration: replace `import { createErpClient } from "@eolent/api-client/erp"` with `createClientFor<Paths, Filterable>(options)` from `@eolent/api-client`, where `Paths` is the `paths` interface that `openapi-typescript` generated for your description and `Filterable` the filterable properties by path.

### Patch Changes

- The report of the mapping, `GET /api/v1/group-mapping` (host permission `Identity.GroupMapping.Read`), is part of the platform description (`openapi/platform.v1.json`): the groups tokens carried in the last 90 days with the roles they map to, the groups nothing maps, the tokens without the groups claim and, where grants come from an external source, when each row was last allowed.

## 0.2.0-alpha.8

### Minor Changes

- Calls to outside services (hub ADR 0022): the Eolent client sends requests only to the origin of its `baseUrl` and throws a `TypeError` before reading the token when a path would leave it; `createServiceClient` (with `ServiceError`) calls an outside service from the browser with its own credential, no cookies, its own origin only and a timeout.
- The tenant of the host operations has an optional `administrator` (`active`, `invited` or `none`): whether somebody holds the tenant's administrator role. The list and the read of one tenant give it where the host has the identity module.

## 0.2.0-alpha.7

### Minor Changes

- The OpenAPI copy of the sample and the generated types follow eolent-dotnet main again (the jobs and holidays endpoints are in the types).
- `openapi/platform.v1.json` now holds the jobs, settings and webhooks operations of the platform modules, so the check of a generated application compares them where the host has them.

## 0.2.0-alpha.6

### Minor Changes

- The client types its `sort` option from the new generated `SortableProperties` (`x-eolent-sortable`, also `ErpSortableProperties`); `@eolent/shell` has `useGridQuery`, which keeps the sort and the column filters of a `DataGrid` in the address and gives them in the forms of the grid and of the API.
- Sign-in behind a same-origin proxy that signs people in and adds the bearer token (an auth gateway or a company's own proxy, hub ADR 0016): `createProxySession` of the new entry point `@eolent/core/proxy` never has a token and never reads the proxy's cookie. "Sign in" sends the browser to the proxy's login page with the path to come back to, a refusal (`invalidate`, from the client's `onUnauthorized`) sends it there again (the parallel requests of a page that all get `401` end the session once and count as one redirect; a loop guard stops after three such redirects within 30 seconds, and the session then stays ended so that the application shows its own sign-in, whose button always goes to the login page), and "sign out" goes to the logout page. The API client takes `credentials` (`include` behind such a proxy). The sample application runs in proxy mode with `VITE_EOLENT_AUTH=proxy`, and the end-to-end tests drive it behind a small test proxy.

## 0.2.0-alpha.5

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.5 and the first release of `@eolent/web` (no change in this package).

## 0.2.0-alpha.4

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.4 (no change in this package). The .NET release gives each clone of the reference identity provider its own Docker Compose project, so a reset in one clone no longer deletes another clone's data.

## 0.2.0-alpha.3

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.3 (no change in this package). The .NET release changes the command line tool for agents (migrations restore a stale host, `add_entity` takes a reference field) and `Eolent.Architecture` (no NetArchTest.Rules).

## 0.2.0-alpha.2

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.2. The ERP description (`openapi/erp.v1.json`, `createErpClient`) is the backend's new golden copy: a PATCH body lists no required properties any more (eolent-dotnet#186), so the generated body types of the ERP PATCH operations have every property optional. The platform and sample descriptions are unchanged.

## 0.2.0-alpha.1

### Minor Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.1 (no change in this package). `@eolent/parties` and `@eolent/invoicing` are no longer published from this repository: their 0.2.0-alpha.1 comes from `eolent-parties-react` and `eolent-invoicing-react` (hub ADR 0013).

## 0.1.0-alpha.2

### Patch Changes

- Released in lockstep with `Eolent.*` 0.1.0-alpha.2 (no change in this package).

## 0.1.0-alpha.1

### Minor Changes

- e9ac85a: `parseError` in the client options: a backend whose error bodies are not Eolent problem details (a surface with its own error shape next to the Eolent one) tells the client how to read them. The function gets the status, the body text and the content type and returns the `Problem` to throw, or `undefined` to keep the default reading; a failing function, or a value without a string `code` and a numeric `status`, falls back to the default reading (the `status` of the error is always the HTTP status; the failure is not reported: a parser that matters logs inside itself).
- 0b2eb74: First version of the API client: a typed fetch client with no runtime dependency, and the pipeline that generates its types from a backend's OpenAPI description (`openapi-typescript`), with a CI check that the generated file is up to date.
- 3808e18: The OpenAPI copies and the generated types follow eolent-dotnet main again (the identity module and the localization resources endpoint are in the types).
- 268d018: The OpenAPI copies and the generated types follow eolent-dotnet main: the tenants endpoints (list, read, suspend, reactivate) are in the types, and the minimal sample's `/api/v1/me/access` is tagged `tenants`.
- d9bbe03: A second typed client: `createErpClient` and `ErpClient` of `@eolent/api-client/erp`, typed from the description of the sales-invoicing host (Parties and Invoicing). `createClient` is generic over the description (`createClientFor`, `ClientOf`).
- 198b5c2: Required header parameters of an operation are required options of the call: a change of a versioned resource must pass `headers: { "If-Match": ifMatch(widget) }`, checked at compile time (`ifMatch` builds the quoted value from the `version`). The description is refreshed from the backend (the widgets gain `version`, the `ETag` header and the 412 and 428 responses).
- 6a7e35a: A session that was lost without a sign-out can be told apart. `createClient` takes `onUnauthorized({ sentToken })`, called when the backend answers `401` (an error in the callback does not change the error that is thrown). `AuthSession` gains the optional `hasEnded()` (true from the moment a signed-in user is gone because the token expired, the renewal failed or the backend refused the token, until the next sign-in; a sign-out by the person does not set it) and `invalidate()` (drops the stored user at once). The OIDC session implements both. `shellMessages` has the texts `shell.session.ended.title`, `shell.session.ended.detail` and `shell.session.signIn` for the page that says "Your session has ended".

### Patch Changes

- 308ecf3: The package ships `openapi/platform.v1.json`, the part of its description that the platform screens (`@eolent/identity`, `@eolent/tenants`, `@eolent/audit`) are typed with, so that a check can compare an application's own description with it.
- 64bd24d: A company has a Reporting tab (for who may read memberships) that shows who reports to whom as an indented list: in force today, on a day, or the whole history. The typed client declares `asOf` of the hierarchy.
- 0f58ce4: The description is refreshed from the backend: the create operations accept an optional `Idempotency-Key` header (pass it in `headers`) and list the `422` and `503` responses. Required header parameters stay required and optional ones optional.
