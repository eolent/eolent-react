# AGENTS.md

Guidance for AI coding agents (and humans) working in this repository.

## What this repository is

The React and TypeScript frontend kit of Eolent. The specification, the conformance suite and the architecture decisions live in the hub, [eolent/eolent](https://github.com/eolent/eolent). When this code and the specification disagree, the specification wins, and the fix is a pull request in one of the two repositories, not a silent difference.

## Layout

```
package.json              root scripts and the pinned tools (private, never published)
pnpm-workspace.yaml       workspace: packages/*
tsconfig.base.json        shared strict compiler options; each package extends it
eslint.config.js          ESLint flat config, strict type-checked rules and the React rules; no warning is allowed
.editorconfig             editor basics; Prettier (.prettierrc.json) decides the formatting
vitest.config.ts          test runner: tests/ and packages/*/src/**/*.test.ts
allowed-licenses.json     licences ADR 0005 allows; used by the CI licence scan
scripts/                  repository scripts (the licence scan)
tests/                    repository-level tests (the layout test)
.changeset/               release notes and the lockstep version group
packages/<name>/          one package per folder; folder name = package name without the scope
```

Packages (ADR 0004, plan items R2 to R5): `@eolent/api-client` (R2, exists), `@eolent/core` (R3, exists), `@eolent/ui` (R4, exists), `@eolent/shell` (R5, exists). The README of each package is its API reference for an agent: the command line indexes `web/node_modules/@eolent/*/README.md` of an application, so `search_docs` answers for the kit. Each README has an `## API` section with one subsection per entry point of `exports` (a heading `### \`@eolent/<package>/<entry>\``) and one bullet per export ("- \`Name\` (kind): ..." under that heading), and `tests/readme-coverage.test.ts` fails when an export has no such bullet under its entry point's heading, when a bullet names something the entry point no longer exports, or when a `notDocumented` entry is stale (a name left out on purpose goes in `notDocumented` of that test, with the reason). Package names are `@eolent/<name>`, lowercase, hyphen-separated. All packages share one version (lockstep, one changeset `fixed` group). The layout test in `tests/layout.test.ts` checks the names and the shared version.

## The API client (R2)

`@eolent/api-client` is a small typed `fetch` client with **no runtime dependency**. Its types are generated from the backend's OpenAPI description by `openapi-typescript` (a development tool, ADR 0005):

- `packages/api-client/openapi/erp.v1.json` is the verbatim copy of the sales-invoicing host's description (`samples/erp/openapi.v1.json` in eolent-dotnet: the platform modules, Parties and Invoicing); its types are `src/generated/erp-schema.d.ts` and the client is `createErpClient` / `ErpClient` of `@eolent/api-client/erp` (the screens of `@eolent/parties` and `@eolent/invoicing` use it). `pnpm api:refresh <path or URL> erp` takes a newer one, and `pnpm api:check` checks both descriptions. `createClientFor<Paths, Filterable>()` makes a client for any description.
- `packages/api-client/openapi/v1.json` is a verbatim copy of a backend's description: the sample's golden file, `samples/minimal/openapi.v1.json` in eolent-dotnet (which that repository's CI keeps equal to what the sample serves). Take a newer one with `pnpm api:refresh <path or URL>`, then `pnpm api:generate`; commit both.
- `packages/api-client/src/generated/schema.d.ts` is generated and never edited. CI runs `pnpm api:check`, which fails when the file is not what the description generates, so a stale or hand-edited file cannot merge. Generated files are not linted or formatted (they are checked by regenerating).
- `createClient({ baseUrl, getToken, getTenant, getLanguage, fetch })` returns `get`, `post`, `put`, `patch`, `delete`; each takes a path of the description and options (`path`, `query`, `filter`, `body`) typed from the operation, and returns the typed success body. A path that does not exist, a missing path parameter or a wrong body is a compile error (the tests check that with `@ts-expect-error`, the one use of it that is allowed). A response that is not a success throws `ApiError` with the problem details (`code`, `status`, `problem.traceId`); a response that is not problem details becomes `Eolent.Unexpected`. A `PATCH` body is sent as `application/merge-patch+json`.
- Header parameters the description declares as required are required options too: a change of a versioned resource must pass `headers: { "If-Match": etag }` (`ifMatch(resource)` builds it from the `version` of the resource, in double quotes, the same as the `ETag`; the client returns bodies, not response headers; spec/api-conventions.md section 7), and leaving it out is a compile error. A stale value answers `412 Eolent.PreconditionFailed` as an `ApiError`; a missing one `428`.
- A create that accepts `Idempotency-Key` (spec/api-conventions.md section 7) takes it as an optional header: `client.post(path, { body, headers: { "Idempotency-Key": key } })` with a key you generate once per intended create (a UUID) and reuse for every retry of it. A repeat with the same body returns the original response; another body is `422 Eolent.IdempotencyKeyReuse`; a request still running answers `503` with `Retry-After`.
- The description must say what the client needs: request bodies come from `Accepts<T>` and responses from `Produces<T>` in the backend (D11 part 3). Named component schemas do not exist yet, so the generated types are inline.

## The core (R3)

`@eolent/core` has no runtime dependency and no UI library; R3 comes in slices so that each library gets its ADR 0005 row before it is used (R3a, this one: the framework-free part; R3b: React bindings such as `usePermission()`; R3c: the OIDC client).

- `createModuleRegistry()`: a frontend module registers `{ name, routes, menu }` (the counterpart of a backend manifest). A route path may have parameter segments (`/invoices/:id`): `matchRoute(path)` returns the route and the decoded values, an exact path or a static segment wins over a parameter, and two paths of the same shape clash. Names, paths, ids and requirements are checked at registration (a route's `permission` and `feature` must belong to the registering module; a menu item must point to a registered route); a failed registration leaves the registry unchanged. `routes(access)` and `menu(access)` return only what the caller may see.
- `createAccess(response)` / `loadAccess(getBody)`: the caller's access from `GET /api/v1/me/access` (spec/permissions.md section 4). Permissions are matched exactly because the list is already expanded by the backend; a feature requirement is met only by a boolean `true`. A body of another shape throws `AccessFormatError`.
- `createTenantContext()`: the current tenant as an observable value (`get`, `set`, `subscribe`), shaped for `useSyncExternalStore`.
- `@eolent/core/react` (R3b) holds the React bindings: `AccessProvider`, `usePermission()`, `useFeature()`, `useAccess()`, `TenantProvider`, `useTenantId()` and `Allowed`. React is an optional peer dependency of `@eolent/core` (declared in `peerDependenciesMeta`), so the main entry point stays React-free; a hook used without its provider throws `MissingProviderError` (a wiring mistake must not look like "no permission"), while an access of `null` (not loaded, signed out) answers no everywhere. Component tests use jsdom through a `// @vitest-environment jsdom` comment in the test file.
- Sign-in (R3c): `AuthSession` (`getToken` is what the API client's `getToken` option takes; `getUser`, `signIn(returnTo)`, `completeSignIn(url)`, `signOut`, `subscribe`) is the only thing the rest of the kit knows about authentication. `createStaticAuthSession(token, user)` serves a token the application already has (the sample's test tokens, tests) and never renews it. `@eolent/core/oidc` has `createOidcSession(options)` over oidc-client-ts (authorization code with PKCE, silent renewal by the library); the library is an optional peer dependency (ADR 0005), no oidc-client-ts type is in the public interface, and a test passes a fake `OidcManager`. The OIDC session keeps tokens in sessionStorage, where any script running in the page can read them: an XSS in an application is a token theft, so applications keep injected script out (a Content-Security-Policy is the usual defence). `completeSignIn` returns the `state` passed to `signIn(returnTo)` (oidc-client-ts's `state`, not its `url_state`). `AuthProvider`, `useAuthSession()` and `useAuthUser()` are in `@eolent/core/react`.
- The sample's description does not type the `me/access` response yet, so `loadAccess` takes a getter of the JSON body and validates it at run time.

## The UI kit (R4)

`@eolent/ui` is Tailwind CSS 4 plus components in the style of shadcn/ui, **copied as source and owned here** (ADR 0005): no component package is installed, so a component is edited in `packages/ui/src` like any other code.

- `@eolent/ui` is a contract (plan `docs/plans/design-system-seam.md`, DS1) and this kit is its default implementation: the package README documents every export (props, roles, labels, keyboard, focus, what a variant means), the stylesheet entry point and the token variables, and `packages/ui/contract/` holds the contract tests, which take an implementation as a parameter (`src/contract.test.tsx` runs them against this kit). A change of an export's behaviour changes the README and the contract tests with it.
- `styles.css` is the one stylesheet an application imports (`@import "@eolent/ui/styles.css";`): it brings Tailwind, `theme.css` and the `@source` line for the kit's own sources, relative to the package. `theme.css` holds the design tokens as CSS variables (light in `:root`, dark under `.dark`) and maps them to Tailwind colours with `@theme inline`; it stays exported for applications that import it after Tailwind themselves. Rebrand by changing the variables. The contract's stylesheet test compiles `styles.css` with Tailwind itself and fails when a token variable is missing in light or in dark.
- `applyTheme(element, mode, prefersDark)` sets the `dark` class; `resolveTheme` resolves `system`.
- Components take the standard props of their element and a `className` that overrides the defaults (`cn()` = clsx + tailwind-merge). Variants use class-variance-authority. Text a component shows (a spinner's label) is passed in by the caller, already localized: the kit has no strings of its own.
- Runtime dependencies are class-variance-authority, clsx, tailwind-merge and TanStack Table (for `DataGrid` only; no TanStack type is in the public interface). Adding Radix UI or another component library for a dialog, a select or a menu needs its ADR 0005 row first.

## The Parties screens (S3)

Frozen copy (see Packages and releases below): the module is developed in `eolent-parties-react`. The description stays until the copy is deleted.

`@eolent/parties` is a frontend module for the shell: `partiesModule()` returns the registration (six routes `/companies`, `/companies/:id`, `/people`, `/people/:id`, `/memberships`, `/relationship-names` with the permissions of the backend manifest and their menu entries), `PartiesClientProvider` gives the pages the `ErpClient`, and `partiesMessages` (English and Czech, every key `parties.*`) is registered in the host's `createMessageCatalog()`. The pages are also exported (`CompaniesPage`, `PeoplePage`, `MembershipsPage`, `RelationshipNamesPage`) for an application with its own routes. Rules the pages follow, which the next module's screens follow too: every change sends `If-Match` from the loaded resource and a refusal with `412` shows "load the current version" while the typed input stays; every create sends one `Idempotency-Key` per form (kept for a retry, renewed after a success) and the submit button is disabled while the request runs; forms do not validate in the browser (`noValidate`), the backend's validation errors are shown under their fields (`fieldErrors`); a control needs its permission (`Allowed`). The body types of the generated client list every property of a create as required, so the pages build the body from the fields with `createBody` and the `as...Body` helpers of `types.ts`. The screens draw only with the parts of the `@eolent/ui` contract (DS1g): `Page`, `Section`, `Toolbar`, `Stack`, `Text`, `Heading`, `ActionRow` (an action with its sentence), `TreeItem` (the reporting tree), `TableCell actions` and `maxWidth` for the filters; `packages/parties/src` is in `contractOnlyFolders`.

## The Invoicing screens (S4, S5)

Frozen copy, like Parties: the module is developed in `eolent-invoicing-react`.

`@eolent/invoicing` is built like `@eolent/parties` (the same rules, the shared pieces in `@eolent/shell/forms` and `@eolent/shell/data`): `invoicingModule()` registers ten routes (invoices, the same page at `/invoices/:id`, sellers, the same page at `/sellers/:id`, tax rates, units, products, customer groups, price lists, customer settings) with the `Invoicing.*` permissions, `InvoicingClientProvider` gives the pages the `ErpClient`, `invoicingMessages` are the `invoicing.*` texts in English and Czech. One `CatalogScreen` serves the master-data lists (the loader is read from the newest config, so the list loads once per entity, not after every render). Rules specific to money and documents: **the browser computes nothing**; the totals of a draft are the preview that the backend returns, read again after every change of a line, and a confirmed invoice shows its stored totals; amounts are shown with `Intl.NumberFormat` in the currency of the invoice and sent as JSON numbers from what the user typed (`numberOrNull`, text that is not a number is left for the backend to refuse). A company is chosen with the `CompanyPicker` (it searches the backend, so no tenant size hides a company). Printing asks for a print link (`POST /invoices/{id}/print-link`) and opens the URL in a new tab with `noopener`: the page is served by the backend with a policy that allows no script and works once, for one minute.

`@eolent/identity` (plan `docs/plans/platform-screens.md`, R7) is the frontend module of the identity platform module, built like `@eolent/parties` but typed with the default `Client` of `@eolent/api-client` (the platform operations are the same in every host): `identityModule()` registers the users (`/users`, `/users/:id`, menu group `administration`) with the permissions `Identity.Users.*`, `identityMessages` has the English and Czech texts, `IdentityClientProvider` gives the screens the client. A control or a route whose permission is not held is not shown, and every request sends one call however often the button is pressed (`useChange`). The screens draw only with the parts of the `@eolent/ui` contract (DS1d): `Page`, `Section`, `Toolbar`, `Stack`, `Text`, `Choice` and `Fieldset` for the permissions of a role, and `maxWidth` for the filters; `packages/identity/src` is in `contractOnlyFolders`, like the shell's folder.

`@eolent/tenants` (R8, the same plan) is the frontend module of the tenants platform module, for host operators: `tenantsModule()` registers `/tenants` and `/tenants/:id` (menu group `host`) with the host permissions `Tenants.Tenants.*` and `Identity.TenantAdministrators.Invite`, which only a host principal can hold; the detail shows the tenant id with a copy button, because the identity provider must put it into the tokens of the tenant's people. Same client rule as identity (`TenantsClientProvider`, the default `Client`). The screens draw only with the parts of the `@eolent/ui` contract (DS1e): `Page`, `Section`, `Toolbar`, `Stack`, `Text`, `Code` (the tenant id, `boxed`) and `maxWidth` for the filters; `packages/tenants/src` is in `contractOnlyFolders`.

`@eolent/audit` (R10, the same plan) is the read-only frontend module of the audit platform module: `auditModule()` registers `/audit-logs` and `/audit-logs/:id` (menu group `administration`) with `Audit.AuditLogs.Read`; the filters are in the address and are sent as the API names them (`occurredAt[gte]`, `actor.id`, `resource.type`, ...); an entry's change set is a table, and a value the backend redacted (`redacted: true`) is never shown. The description types `actor`, `resource` and `changes` as free objects, so the screens read them through the shapes in `types.ts`.

## The shell (R5)

`@eolent/shell` is the admin shell. It depends on `@eolent/core` (registry, access, auth user), `@eolent/ui` (components) and `@eolent/api-client` (`ApiError`), and has one third-party runtime dependency, intl-messageformat (ADR 0005).

- `Shell({ registry, access, path, onNavigate, user, onSignOut, title })` is router-agnostic: the application owns the router (TanStack Router is the architecture's choice) and passes the current `path` and an `onNavigate`; menu entries are real links that navigate through `onNavigate` on a plain click. A registry of `ComponentType` routes renders the page of `path` after an access check; `access === null` shows a spinner, an unknown path "not found", a path the caller may not open "no access".
- The shell gives the page of a route its parameters (`useRouteParams()`), and `useSelectedRecord(base)` keeps the open record of a list page in the address: `/invoices` is the list, `/invoices/<id>` the same page with that record open, so a record can be linked, reloaded and left with Back; `RecordLink` is the row link (a plain click selects, a click with a modifier is an ordinary link). The two routes share one component, so the boundary and the page's state (filters) are kept when a record opens. Outside a shell the selection is plain state, which is what a page test sees. The filters of a list page are in the query string too (`useSearchState({ q: "", status: "active" })` returns the values and `update(patch)`, which changes several in one move and replaces the history entry; a filter at its default is left out of the address): give `Shell` the `search` prop and an `onNavigate(path, { replace })` that honours `replace`, otherwise the filters are plain state. A record that opens keeps the filters of the list. A list page with filters keeps them in the address and shows a "Clear filters" button while one is set. A form that edits a record calls `useUnsavedChanges(dirty)` with whether it differs from the loaded record: the shell then asks "Leave without saving?" before a move from the menu, the palette or a record link, and the browser asks before the tab is closed (the Back button is not held). A record of which there can be any number (a company, a person) is chosen with one combobox (`EntityPicker`, `CompanyPicker`, `PersonPicker`): the box shows the chosen name, typing searches the backend, the matches are a listbox (mouse, arrow keys, Enter, Escape). Countries, currencies and languages are free text fields with a list of suggestions in the user's language (`useIsoSuggestions()`, `FieldSpec.suggestions`): the code is stored, the name is read, and a code outside the list is still sent for the backend to judge. `Fields` takes `columns={2}` for the long form of a record's own page (two columns from the small breakpoint up; a textarea or a `wide` field takes the row); dialogs stay one column. The sentence of an `ActionRow` describes its buttons (`aria-describedby`). Every page has one `h1`: the title of its main card (`<CardTitle as="h1">`), and the card of a record that opens under it is an `h2`. The "Go to" palette (Ctrl or Cmd + K) finds pages and records: a module lists `search: [{ id, label, permission, useSearch }]` in its registration (`useSearch` is a hook returning a `(query, signal) => results` function with a stable identity; a result has `id`, `label`, optional `detail` and the `path` of the record's page), which the palette runs after two characters with a short delay, and a record page that exists should be findable from it. A module lists `create: [{ id, label, route, permission }]` for the header's "+ Create" menu: a click goes to the list page of the route with `?new=1`, and that page calls `useCreateRequest(() => setCreating(true))` to open its create dialog (the hook takes the mark out of the address); a list page with a create dialog should be in the menu. A toast can carry an action (`notify(message, tone, { label, run })`, `useChange().run(call, { undo })`): a removal that can be taken back says so ("Undo") instead of asking first.
- The shell draws only with the parts of the `@eolent/ui` contract (DS1c): its frame is `AppFrame`, `AppHeader`, `AppNav`, `AppMain` and their pieces, the person's menu a `PopoverPanel`, the palette's and the pickers' lists `Listbox`, the toasts `ToastRegion` and `Toast`. A `className`, `class` or `style` attribute and an import of Tailwind, tailwind-merge or class-variance-authority fail the lint in `packages/shell/src` (tests exempt), and `tests/screen-styles.test.ts` refuses a stylesheet there that brings its own look (decision 3 of the plan; each converted package adds its folder to `contractOnlyFolders` of `eslint.config.js` and to that test).
- Every page renders inside an `ErrorBoundary`: an `ApiError` shows as `ProblemAlert` (title, detail, trace id, "Try again"); any other error shows only "Something went wrong", because its message can hold internals.
- Messages are ICU MessageFormat behind the kit's own `Translator` (`t(key, values)`). `loadTranslator(getBody, culture, shellMessages)` reads `GET /api/v1/localization/resources/{culture}` (spec/localization.md section 6) and falls back to the shell's own English `shell.*` texts for keys a backend lacks; a key nobody defines shows as itself. An invalid message is shown as written, a missing argument leaves the message unformatted; neither throws. Components never hold display text: menu labels are keys, passed through `t`.
- i18next, named in the architecture overview, was replaced by intl-messageformat behind `Translator` (ADR 0005, a decision change; the exit option is i18next-icu behind the same interface).

## The sample application (R6a)

`apps/sample` (`@eolent/sample-app`, private, never published) is a Vite + React application that wires the whole kit against the sample backend of eolent-dotnet (`samples/minimal`): the shell, a Widgets module (list and create, with the backend's validation errors shown as problem details) and an Audit log viewer, English and Czech, light and dark.

Run it:

```bash
# 1. the backend (eolent-dotnet): PostgreSQL, then the sample host, which writes test tokens to a file
docker run -d --name eolent-sample-pg -e POSTGRES_PASSWORD=postgres -p 55432:5432 postgres:17-alpine
docker exec eolent-sample-pg psql -U postgres -c "create database eolent_sample"
cd samples/minimal/Eolent.Samples.Minimal
EOLENT_SAMPLE_CONNECTION="Host=localhost;Port=55432;Username=postgres;Password=postgres;Database=eolent_sample" \
EOLENT_SAMPLE_TOKENS_FILE=/tmp/eolent-sample-tokens.env ASPNETCORE_URLS=http://localhost:18080 dotnet run -c Release

# 2. this repository
pnpm install
pnpm --filter @eolent/sample-app dev      # http://localhost:5173
```

- The dev server proxies `/api` and `/openapi` to `EOLENT_API_URL` (default `http://localhost:18080`), so the browser makes same-origin requests and the backend needs no CORS.
- The backend issues new test tokens at every start. The dev server serves them at `/dev/tokens` (from `EOLENT_SAMPLE_TOKENS_FILE`, default `/tmp/eolent-sample-tokens.env`; development server only, not in the build), and the sign-in page offers one button per token (tenant A, tenant B, a limited user, a host principal and so on) or a pasted token. They are test tokens of the sample backend, not credentials of anything. The tokens endpoint answers 403 to any request that does not come from the loopback address, so `--host` does not put them on the network.
- The application owns what the kit leaves open: the router (here `history.pushState`, three lines, the shell only needs `path` and `onNavigate`), the sign-in (a static session over a test token; a real application uses `@eolent/core/oidc`) and the page components of its modules.
- Its backend responses are typed from the golden OpenAPI file (`pnpm api:refresh` to update), so the pages break at compile time when the backend contract changes.

## The end-to-end tests (R6b)

`e2e/` holds the Playwright tests that drive `apps/sample` in a real browser against the sample backend of eolent-dotnet: sign-in as tenant A, create a widget, the backend's validation error as problem details, the audit log showing the create, a user without permissions getting no menu and "No access", Czech and dark mode, sign-out. They find elements by role and text, the way a user does.

```bash
pnpm e2e                                   # the backend must be running (see the sample application above)
E2E_BROWSER_CHANNEL=chrome pnpm e2e        # use an installed Chrome instead of Playwright's Chromium
```

`pnpm e2e` starts the sample's dev server itself unless one already runs on port 5173. Locally Playwright's own Chromium needs a one-time `pnpm exec playwright install chromium` (a download of a few hundred MB); `E2E_BROWSER_CHANNEL=chrome` avoids it.

In CI the job `e2e (sample app against the sample backend)` checks out eolent-dotnet (main), builds and starts the sample backend on PostgreSQL, checks that this repository's OpenAPI copy equals the backend's golden file, and runs the tests. eolent-dotnet is private, so the job needs the secret `EOLENT_DOTNET_READ_TOKEN` (a fine-grained token with read access to the contents of eolent/eolent-dotnet); without it the job says so and passes, so it is a gate only once the secret exists.

### The screenshots (DS1b-2)

`e2e/screenshots/` holds the screenshot test of the design-system plan (decision 7): every page of both samples in the states a sample reaches (the list, a record open, the create dialog, a validation error), light and dark, 1280 and 390 px wide, plus the invoice editor at 1152 px. The images in `e2e/screenshots/__screenshots__/` are what the screens look like today; a change that moves a pixel fails the test, and an intended move is accepted by updating the images in the same pull request, with the before and after images in its description.

```bash
pnpm e2e:screenshots            # compare with the committed images (both backends must be running)
pnpm e2e:screenshots:update     # render them again; review every changed image before committing
pnpm e2e:screenshots -g invoices   # further arguments go to playwright test
```

- The images are rendered in one place only: the browser of the Playwright container image of the pinned Playwright version (`mcr.microsoft.com/playwright:v<version>-noble`), which `scripts/e2e-screenshots.sh` starts with `docker run` as a browser server. The tests and the dev servers (ports 5183 and 5184) run on the machine, and the container's browser reaches them through the Playwright connection. The configuration refuses to run without the container, so an image is never rendered by a local browser.
- The test signs in as tenant B (the end-to-end tests use tenant A) and seeds its data through the API: invented names, fixed dates, each record made only when it is missing. The browser's clock is fixed; what the backend makes differently on every run (today's date, times of day, record ids, trace ids) is written over with fixed values of the same format before each image, so it cannot move a column; animations and the caret are off. Use backends on empty databases for an update, as CI does; the backends are found with the variables of the end-to-end tests (`EOLENT_API_URL`, `EOLENT_SAMPLE_TOKENS_FILE`, `EOLENT_ERP_API_URL`, `EOLENT_ERP_TOKENS_FILE`).
- In CI the job `screenshots (both samples in the Playwright container)` starts both backends on empty databases and runs `pnpm e2e:screenshots`; on a difference it fails and uploads the expected, actual and diff images as the artifact `screenshot-differences`. Like the end-to-end job it needs `EOLENT_DOTNET_READ_TOKEN` and passes without being a gate when the secret is missing.
- The tenants screens are taken as the erp backend's host operator (`EOLENT_TOKEN_HOST_SWITCH`): for a token with no tenant `apps/erp-sample` names the newest tenant in `X-Eolent-Tenant`, because `GET /api/v1/me/access` is tenant-scoped (spec/permissions.md section 4).
- Not in the images (component tests cover them): empty lists, a refused change (`412`), and the entries of `apps/sample`'s audit log (the page has no filter and the log grows with every run, so the test cuts the backend's answer to its newest entry with fixed values).

## Packages and releases (P0)

The packages point at `src` inside the repository and at `dist` when packed (`publishConfig`). `pnpm build` compiles each package with `scripts/build-package.ts` (extensions rewritten to `.js` in the JavaScript and the declarations); a new package needs a `tsconfig.build.json`, the `build` script, `files`, `publishConfig` and a README like the others. `pnpm check:packages` and `pnpm check:consumer` check the tarballs and install them into an empty project; both run in CI. `@eolent/parties` and `@eolent/invoicing` are `private`: they are add-on modules that move to repositories of their own (`eolent-parties-react`, `eolent-invoicing-react`; hub ADR 0013). `0.1.0-alpha.1` was their last version published from here, so the package check skips them and the consumer test does not install them. **`packages/parties`, `packages/invoicing` and `apps/erp-sample` are frozen**: they are still built, tested and used by `apps/erp-sample` here until they are deleted, but every change to the screens goes to `eolent-parties-react` or `eolent-invoicing-react`, where the published packages come from. The workflow `Frozen add-on copies` (`scripts/check-frozen-copies.sh`) refuses a pull request that changes them, except `CHANGELOG.md` files and the version lines of `package.json` (the lockstep release, dependency updates). A kernel change that breaks their build may fix them with the label `frozen-copy-change`, and the same fix goes to the add-on repository. A plan here that names Parties or Invoicing steps (`docs/plans/data-grid.md`, `docs/plans/design-system-seam.md`) means the add-on repositories now. Releases are described in `docs/releasing.md`.

## Rules

1. TypeScript strict. Do not weaken `tsconfig.base.json` or add `any`, `@ts-ignore` or eslint-disable comments to make a check pass; fix the code, or discuss a rule change in its own pull request.
2. Package versions are exact (`save-exact`), and `pnpm-lock.yaml` is committed. CI installs with `--frozen-lockfile`.
3. A new runtime dependency must be permissive (Apache-2.0, MIT, BSD or similar, ADR 0005). The `licences` check fails on a runtime dependency whose licence is not in `allowed-licenses.json`; do not add a licence there without a decision in the hub. Development tools are not scanned.
4. Third-party types stay out of a package's public API where a thin abstraction is practical (ADR 0005, rule 3).
5. A change to a published package needs a changeset (`pnpm changeset`).
6. Sign off every commit (`git commit -s`); the DCO check rejects unsigned commits.
7. Never commit secrets, credentials, tokens or personal data.
8. Keep pull requests small and tied to one plan item.
9. **Every record has its own address** (the rule is ADR-0010-R1 in the hub, which ReviewBot applies from the hub tag pinned in `.reviewbot.yaml`; this is how it is met here). A record that opens only as local state cannot be linked, reloaded or left with Back, which is a defect, not a style choice. A page that lists records and opens one registers two routes for the same component, `/things` and `/things/:id`, and keeps the open record with `useSelectedRecord("/things")`; the name in a row is a `RecordLink`, the open row is `aria-selected`. A test of the module counts its routes, and the end-to-end test of a new record page checks the address after opening a record and after a reload. Master-data lists that edit a row in a dialog have no detail page and are the exception.
10. This repository is built to be public. A new file, test, fixture, document or commit message does not name a customer, an employer, an internal project, or the contents or the location of a private repository, and does not hold the path of a machine; sample data uses invented names and the domains `example.com`, `*.example` and `*.test`. The one thing that may be named is a repository that a reader needs to reproduce a build (the CI of this repository checks out eolent-dotnet, for instance). A reference to a plan that lives elsewhere says what the plan decided, not where it is kept. Review and ReviewBot hold the rule; before each release the maintainers also scan the whole history with a list of names that is kept outside the repository.

## Standards

ReviewBot holds pull requests in this repository to the rules the hub generates from its ADRs (the list is in the hub's `standards/rules.yaml` at the tag named in `.reviewbot.yaml`; the frontend interface conventions are ADR 0010). A finding cites a rule id; it is advice, not a gate, and the ADR it comes from is the authority. How this is configured, and how to adopt newer rules, is in the comments of [`.reviewbot.yaml`](.reviewbot.yaml).

## Checks before proposing a change

```bash
pnpm install
pnpm check            # typecheck, lint, format check, tests
pnpm scan:licences    # runtime dependency licences
```

CI runs the same on every pull request (`check`, `licences`, and `DCO sign-off`).
