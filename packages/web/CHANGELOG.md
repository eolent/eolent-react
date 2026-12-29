# @eolent/web

## 0.2.0-alpha.20

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.19

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.18

### Minor Changes

- Definition version 2 takes `softDelete` (hub ADR 0039): the generated screens of a soft-deleted entity offer _Undo_ after a removal to a person who may restore, a _Deleted_ view with _Restore_ and _Purge_ to a holder of either permission, and a notice for a deleted record opened by its address; the generated screens come with their texts and tests. An entity without the flag is unchanged. The web template's lock file follows the updated dependencies.

## 0.2.0-alpha.17

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.16

### Minor Changes

- Languages plan, step L3: the plumbing for twelve languages. `@eolent/shell` exports `supportedCultures` (the hub's list, with each language's own name), `negotiateCulture` and `chooseCulture` (a browser's `pt-PT` finds `pt-BR`, `zh-CN` finds `zh-Hans`, `zh-TW` and `ru` find English, not Simplified Chinese), the `CulturePicker` and `loadShellMessages`. The message catalog takes a language as a function that loads it (`catalog.register("parties", { en, de: () => import("./messages.de.ts") })`) and `catalog.load(culture)` fetches it, so a first download carries one language; a language with no file shows English. The web template and the sample app pick the language with the picker, keep the choice in the browser and wire the texts through `loadShellMessages` and `catalog.load`.
- Languages plan, step L4: the shell and the Identity, Tenants, Audit, Jobs, Settings and Webhooks screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese (machine drafts, unreviewed). Each language is its own lazy file (`messages.de.ts`, `shell-messages.de.ts`, ...): the packages export `identityLanguages` and the like next to `identityMessages`, and an application registers `{ ...identityMessages, ...identityLanguages }`; `registerPlatformModule` takes both. The web template registers them and the sign-in form has its two texts in all twelve languages. The tests check every file against English (keys, named arguments, plural forms).

## 0.2.0-alpha.15

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.14

### Minor Changes

- `eolent-web collection-action` adds a button for an action on the whole collection to an entity's list page (decision 3 of the collection actions plan), and the generated list page has the marker for it in its `actions` (a function, which needs the next `@eolent/shell`). The command lines call it from `action add --collection --ui`.

## 0.2.0-alpha.13

### Minor Changes

- Own records (hub ADR 0034): `@eolent/web` reads an `owner` block in an entity definition (`rule`, `readAllPermission`, `writeAllPermission`) and writes the owner column, the _Mine_ and _All_ choice for a person who holds ReadAll, the owner read-only on a person-owned record and a department picker in the forms of a department-owned entity, with a shared `owners.tsx` and tests; an entity without the block is written as before.
- Files while a record is created: the generated create form of an entity with `"attachments": true` shows the chooser to a person who holds the entity's Update permission.

### Patch Changes

- The generated detail of an entity with `"attachments": true` that cannot be removed defines `t`, which the title of its files part uses; before, the screen did not compile.
- The generated tests of an owned entity no longer match the list's columns menu when they check that the form has no owner field, wait for the caller's one department to be chosen before _Create_, and check that the department is not an editable select for a person who may not give records away without failing on the page's other selects.

## 0.2.0-alpha.12

### Minor Changes

- Every `ListPage` has _Export to Excel_: an `.xlsx` file with every row of the list as it is filtered, searched and sorted, and the columns shown. Dates, numbers and yes/no are typed cells. The file is made in the browser from the list's own `load`, so it holds only what the person may read. A list of more than 10,000 rows (`exportLimit`) asks before it exports the first ones; a long export shows its progress and can be cancelled; `exportable: false` takes the button away.

  **For the screens of an application** (the button is there without any change): use `...pageParameters(query, 25)` for `limit` and `cursor` in `load`, so an export reads 200 rows a call and knows how many there are; give a column drawn as a badge or a linked record a `value`, otherwise the file has its raw property (an id). Newly generated screens use `pageParameters` already.

  **For a design system of your own:** `DataGrid` has the optional `onVisibleColumnsChange`; without it an export holds every column.

- An export to Excel writes the names of linked records instead of their ids.

  - `@eolent/shell`: `useListPage` and `ListPage` take `exportNames`, by column: how the names behind a column of ids are read (`NamesReader` of `@eolent/shell/data`, with `takesIds` and `byIds`). Names are read 50 in a call where the records' list takes `filter[id]`, which lists generated by the same release of the backends do. Where it does not, at most 200 names are read one by one. A name that was not read leaves the id in the file, and the message at the end says how many.
  - `@eolent/web`: a generated list gives `exportNames` for its references, with one new file for each record referred to (`ticket-names.ts`). A screen made earlier keeps working and exports the ids; to give it names, add that file and the option as a newly generated screen has them.
  - The fonts of the file name their family (sans serif), for a viewer that does not have Calibri.

- A definition of version 2 can say `"attachments": true`: the record's page then gets a _Files_ part (`RecordFiles`) with the entity's own file operations, and the chooser and _Remove_ only for a person who holds the entity's Update permission.

## 0.2.0-alpha.11

### Minor Changes

- The web template tells an open page that a new version was deployed: `vite.config.ts` bakes a build id (`EOLENT_BUILD_ID`, else `GITHUB_SHA`, else the commit, else the time) into the bundle as `__EOLENT_BUILD_ID__` and writes it to `version.json`; `App.tsx` passes it to the shell's `versionCheck`; the Caddyfile revalidates everything but `/assets/` (`Cache-Control: no-cache`) and keeps the hashed files for a year (`immutable`). A proxy or CDN in front of the site must pass these headers or revalidate `index.html` and `version.json`. `eolent-web upgrade` moves the four files an application has not edited and lists the others.

## 0.2.0-alpha.10

### Minor Changes

- The list screens that `entity add --ui` writes are `ListPage`s (list page plan L1e): `useListPage` with the declared sort and filters, the columns, the create button in the empty state, the open record and the create dialog, instead of their own composition. A screen written before keeps its code until it is moved (the `update-screens` skill). `ListPage` takes `empty.action`, a create button shown beside the "nothing yet" text only.
- `eolent-web upgrade` (list page plan L1g) moves the `@eolent/*` pins and brings the template of the new version into a web project. Files the project never edited are replaced and new ones are written. Edited files and files the new template removed are listed, the edited ones with the template's change as a diff, and exit code 3 says some were left. The old template is rendered by the old `@eolent/web` through npm. `add` now records its parameters in `eolent-web.json`, so a later upgrade needs no options. The npm call never goes through a shell (on Windows npm's `npm-cli.js` runs under the same Node), every value read from `eolent-web.json` or the pins is checked first, and `--api-url` (of `add` too) takes a host, a port and a path only.
- The screen rule of the record page plan (L2c, decision 8). A web project's `npm test` now first runs `scripts/check-screens.mjs`, which refuses in `src/` a plain description list or table (`dl`, `dt`, `dd`, `table`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td`), which the kit does not style, as well as a `className`, `class` or `style` attribute and a styling import. `eolent-web upgrade` brings the script in; when the project still has such screens it writes the check with `--report` (it lists them and passes), lists the screens to move and exits 3. In this repository the same elements fail the lint of every screen package and application.
- The detail that `eolent-web screens` writes is a `RecordSection` (record page plan, L2e): the record as text, _Edit_ in place, _Remove_ in the header, the sections of the children as related parts. It replaces the form that was always open and, for an entity without an update, the disabled form. References are `picker` fields, so one field description serves every form and the read view. Screens written earlier are not changed. The section of children that are only read no longer imports what it does not use, which failed the type check.

  In `@eolent/shell`, the `title` of a `RelatedPart` is optional (leave it out when the content is a section of its own), and `labelField` works for a `text` field: the name of a referred record that has no page.

### Patch Changes

- The generated web project's `Caddyfile` no longer compresses `/api/*`. Caddy changes the ETag of a response it compresses (`"…-gzip"`), and the host refused that tag when the browser sent it back in `If-Match` (412), so no record could be changed through the proxy. Projects generated earlier: replace `encode zstd gzip` with `@compress not path /api/*` and `encode @compress zstd gzip`.
- The web template's README tells an agent that a list screen is a `ListPage` (list page plan L1f): column filters on declared properties, `toolbar` filters, page actions with their outcome in a toast.
- The web template's README tells an agent that the open record of a list is a `RecordSection` (record page plan, L2f): one description per field for the text and the form, actions in the header, related lists under the fields.
- `@eolent/ui` uses tailwind-merge 3.7.3, and the lock file a new web project starts with follows it.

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
