# @eolent/core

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

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.16

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.15

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.14

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.13

### Minor Changes

- Own records (hub ADR 0034): `@eolent/core` reads an optional `userId` of `GET /api/v1/me/access` (the caller's own user record).

## 0.2.0-alpha.12

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.11

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.10

### Minor Changes

- One web build works against single-tenant and multi-tenant deployments (hub ADR 0017). `Access` has `tenancy` (`single` or `multi`, read from `GET /api/v1/me/access`; a missing or unknown value is `multi`, so older backends behave as before) and `isSingleTenant`, and a route, menu item, create entry or search can say `multiTenantOnly: true`: a `single` deployment never shows it. The host screens (tenants, host jobs, host settings, host webhooks) are marked, and the shell shows no tenant name in a single-tenant deployment.

## 0.2.0-alpha.9

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.8

### Patch Changes

- No change of its own; released in lockstep with `Eolent.*` 0.2.0-alpha.8.

## 0.2.0-alpha.7

### Patch Changes

- No change of its own; released in lockstep with `Eolent.*` 0.2.0-alpha.7.

## 0.2.0-alpha.6

### Minor Changes

- Sign-in behind a same-origin proxy that signs people in and adds the bearer token (an auth gateway or a company's own proxy, hub ADR 0016): `createProxySession` of the new entry point `@eolent/core/proxy` never has a token and never reads the proxy's cookie. "Sign in" sends the browser to the proxy's login page with the path to come back to, a refusal (`invalidate`, from the client's `onUnauthorized`) sends it there again (the parallel requests of a page that all get `401` end the session once and count as one redirect; a loop guard stops after three such redirects within 30 seconds, and the session then stays ended so that the application shows its own sign-in, whose button always goes to the login page), and "sign out" goes to the logout page. The API client takes `credentials` (`include` behind such a proxy). The sample application runs in proxy mode with `VITE_EOLENT_AUTH=proxy`, and the end-to-end tests drive it behind a small test proxy.

## 0.2.0-alpha.5

### Patch Changes

- React lint rules are enforced (zero warnings); the code of this package follows them, with no change to its API or behaviour. Released in lockstep with `Eolent.*` 0.2.0-alpha.5 and the first release of `@eolent/web`.

## 0.2.0-alpha.4

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.4 (no change in this package). The .NET release gives each clone of the reference identity provider its own Docker Compose project, so a reset in one clone no longer deletes another clone's data.

## 0.2.0-alpha.3

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.3 (no change in this package). The .NET release changes the command line tool for agents (migrations restore a stale host, `add_entity` takes a reference field) and `Eolent.Architecture` (no NetArchTest.Rules).

## 0.2.0-alpha.2

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.2 (no change in this package). The .NET release fixes the `eolent` MCP server's restores with NuGet's signature check on and pins old transitive packages to supported versions.

## 0.2.0-alpha.1

### Minor Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.1 (no change in this package). `@eolent/parties` and `@eolent/invoicing` are no longer published from this repository: their 0.2.0-alpha.1 comes from `eolent-parties-react` and `eolent-invoicing-react` (hub ADR 0013).

## 0.1.0-alpha.2

### Patch Changes

- Released in lockstep with `Eolent.*` 0.1.0-alpha.2 (no change in this package).

## 0.1.0-alpha.1

### Minor Changes

- 722553c: Sign-in: the `AuthSession` interface (token for the API client, user, sign-in, sign-out), `createStaticAuthSession` for tests and the sample's test tokens, the `@eolent/core/oidc` entry point (`createOidcSession`: authorization code with PKCE over oidc-client-ts, an optional peer dependency; silent renewal needs `silentRedirectUri` or the `offline_access` scope), and `AuthProvider`, `useAuthSession()` and `useAuthUser()` in `@eolent/core/react`.
- dda45f8: React bindings in the `@eolent/core/react` entry point: `AccessProvider`, `usePermission()`, `useFeature()`, `useAccess()`, `TenantProvider`, `useTenantId()` and `Allowed`. React is an optional peer dependency, needed only by that entry point.

  `TenantContext` members are now readonly function-typed properties instead of methods, so they can be passed to `useSyncExternalStore` without binding; an implementation written with method syntax still satisfies the interface.

- 1f5880f: First version of the core: the module registry (routes and menu with permission and feature requirements, checked at registration), the access model for `GET /api/v1/me/access` (`createAccess`, `loadAccess`), and the tenant context. No UI library is involved yet.
- 8a55700: A "+ Create" button in the header: modules register `create` entries (`CreateDefinition`, `registry.creates(access)`), a choice goes to the list page with `?new=1`, and the page opens its create dialog (`useCreateRequest`). Company, person, invoice and product are offered.
- 10a69a1: The menu has sections. A menu entry may name a `group` (`sales`, `directory`, `catalog`, `settings`; any lowercase id): the shell lists the entries without a group first, then each group under its heading (`shell.group.<id>`, English in the shell's messages) in the order of its first entry. Parties and Invoicing put their entries in Sales (Invoices), Directory (Companies, People, Memberships), Catalogue (Products, Price lists, Customer groups, Units, Tax rates) and Settings (Sellers, Customer settings, Relationship names), with the daily work first.
- 9628e35: An open record is in the address. Route paths may have parameters (`/invoices/:id`; `matchRoute` returns the route and the decoded values, `RouteMatch`), the shell gives a page its parameters (`useRouteParams`), and `useSelectedRecord` / `RecordLink` keep the record of a list page in the URL. The companies and invoices pages are also served at `/companies/:id` and `/invoices/:id`: the row is a real link, and a record can be linked, reloaded, opened in a new tab and left with Back. The menu entry of a list stays current while one of its records is open, and the document title follows it.
- f00a1b7: The "Go to" palette finds records: a module registers searches (`ModuleRegistration.search`, `SearchDefinition` with a `useSearch` hook; `registry.searches(access)`), and the palette runs them after two characters, with a short delay, and lists the results after the pages. Companies, people and invoices (by document number) are searched.
- 6a7e35a: A session that was lost without a sign-out can be told apart. `createClient` takes `onUnauthorized({ sentToken })`, called when the backend answers `401` (an error in the callback does not change the error that is thrown). `AuthSession` gains the optional `hasEnded()` (true from the moment a signed-in user is gone because the token expired, the renewal failed or the backend refused the token, until the next sign-in; a sign-out by the person does not set it) and `invalidate()` (drops the stored user at once). The OIDC session implements both. `shellMessages` has the texts `shell.session.ended.title`, `shell.session.ended.detail` and `shell.session.signIn` for the page that says "Your session has ended".
- ecf8f78: The header has a person's menu and shows the tenant. `GET /api/v1/me/access` may carry the tenant's display name (`tenantName`, optional in the specification): `parseAccessResponse` reads it (anything but a non-empty string is taken as no name, so a cosmetic field never stops the application) and `Access.tenantName` has it. `Shell` shows the name beside the title, and the user, the application's own controls (`actions`: language, theme) and Sign out are in a menu behind an avatar button named "Account menu: <name>" (a disclosure panel: Escape closes it and returns the focus to the button, so does a click outside). With nobody signed in the controls stay in the header as before. New texts `shell.user.menu` and `shell.user.tenant`. **Tests and applications that clicked "Sign out" or the language and theme buttons in the header open the menu first.**
