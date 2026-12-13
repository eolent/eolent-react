# @eolent/web

## 0.2.0-alpha.9

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.8

### Minor Changes

- A generated list page (`eolent entity add --ui`) is a `DataGrid` with a "Created" column: it sorts and filters by what the backend's list declares and keeps the choice in the address. The web template's `scripts/generate-api.mjs` also writes `src/generated/lists.ts`; a project written earlier takes the new script before it generates new screens.
- The web image lists outside origins for the screens in `WEB_CONNECT_ORIGINS`, which `scripts/start-web.sh` checks (no wildcard, no path) before Caddy adds them to `connect-src`. The variable has effect once the deployment kit passes it to the web service.

## 0.2.0-alpha.7

### Minor Changes

- `eolent-web add --auth proxy` writes a web project for an application behind a same-origin proxy that signs people in and adds the bearer token (hub ADR 0016, the guide "Using your company's sign-in and permission services"): the sign-in is `createProxySession` of `@eolent/core/proxy`, the API clients send the browser's cookies and end the session on a refusal, which goes to the proxy's login page; the project keeps the identity module's screens and has no OIDC client. The proxy's login and logout pages are `VITE_LOGIN_URL` and `VITE_LOGOUT_URL` (`/login` and `/logout` by default), also as build arguments of its Dockerfile. The template's lock file keeps oidc-client-ts and what only it needs for `--auth oidc` alone.
- Entity definition version 2 (`@eolent/web`): a field of fixed values with a default is a select with a label per value; a reference shows the referred record's name as a link to its page; under a record's detail, the sections of the entities that refer to it (their list, a form that adds one, Remove); a lookup (`lookup: true`, a short list a tenant manages) is picked with a select of all its rows by `sortOrder`. Version 1 writes the same screens as before. `RecordLink` (`@eolent/shell`) without `onSelect` links to a record of another page.
- The web project registers the screens of the settings, jobs and webhooks platform modules (`@eolent/settings`, `@eolent/jobs`, `@eolent/webhooks`) after the application's own modules, like the identity, tenants and audit screens; each shows only for a person who holds its permission, so the jobs and webhooks screens stay hidden in a host without those modules. An additive change to the template: an application generated before it gets the screens by adding the three packages and the three `registerPlatformModule` lines and client providers. `openapi/platform.v1.json` of `@eolent/api-client` now holds the jobs, settings and webhooks operations too, so the check of a generated application compares them where the host has them.

## 0.2.0-alpha.6

### Minor Changes

- The generated typed client of an application also has `SortableProperties` (`src/generated/sortable.ts`, from `x-eolent-sortable`), so the `sort` option of a list call is typed from the host's description. Run `npm run api:generate` to get the file.
- The web project and the screens that `entity add --ui` writes use only the parts of the `@eolent/ui` contract (DS1i of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation is on-brand everywhere: the sign-in page is a `Page` in a `Standalone`, a list is a `Page` with its open record (`Section`) and create dialog as its `detail`, the forms hold their fields in a `Stack`, and the record link is a `RecordLink` with `variant` and `size`. The stylesheet of a new web project is `@import "@eolent/ui/styles.css"` and its own body colours, without the `@source` lines of the kit's packages. The sign-in page and the spinner have the `xl` padding (1.5rem) instead of 2rem; nothing else looks different. An existing project keeps its files; its `@source` lines can be removed once it uses this version of the kit.

### Patch Changes

- The web project template imports `@eolent/ui/styles.css` (new in `@eolent/ui` 0.2.0-alpha.6) instead of the Tailwind import, the theme import and the `@source` line for the kit. A web project made before keeps working with its own three lines; to take the new one, replace them with `@import "@eolent/ui/styles.css";`. Nothing changes on screen.
- The web project starts with a lock file (`package-lock.json`): the third-party packages pinned by registry address and sha512 hash, the @eolent packages at the project's version. Without it the first `npm install` resolved the tree itself, which npm 10.9.3 (the npm of Node.js 22.18) could not do (`Cannot read properties of null (reading 'edgesOut')`). The README names the host address the development server proxies to, instead of the .NET host's port for every backend.

## 0.2.0-alpha.5

### Minor Changes

- First release. The backend-neutral web project tooling of Eolent, run through `npx @eolent/web` (its command `eolent-web`): `add` writes a web project (Vite, React and the `@eolent/*` kit, with OIDC or password sign-in), `screens` writes the screens of an entity from its definition file (list, create form, detail, texts and tests), and `sync` regenerates the typed client from the host's OpenAPI description. The Kotlin command line (eolent-kotlin 0.2.0-alpha.5) calls it for `web add`, `web sync` and `--ui`. Needs Node.js 22.18 or newer.
