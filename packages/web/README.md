# @eolent/web

The web project of an Eolent application, for any backend: writes the project (Vite, React, the `@eolent/*` kit), keeps its typed client in step with the host's OpenAPI description, and writes the screens of an entity. The .NET and Kotlin command lines call it (`eolent web add`, `eolent web sync`, `entity add --ui`), so the screens are the same whatever language the backend is written in.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npx @eolent/web@<version> add --name Tickets --eolent-version <version> --api-url http://localhost:8081
```

## Using it

```
eolent-web add [--web <folder>] --name <Name> --eolent-version <version> --api-url <url> [--auth oidc|own|proxy]
eolent-web sync --openapi <file or URL> [--web <folder>]
eolent-web screens --definition <file> [--web <folder>]
eolent-web collection-action --definition <file> --verb <Verb> --route <route> [--body none|empty] [--web <folder>]
eolent-web upgrade [--web <folder>] --eolent-version <version> [--from <version>] [--name <Name> --auth oidc|own|proxy --api-url <url>]
```

- `add` writes the web project into `web` (or `--web`): the same files `dotnet new eolent-web` writes. A folder that is already a web project is left alone; a folder with other files is refused. `--api-url` is where the development server proxies `/api` and `/openapi` (the .NET host listens on 5000, a Kotlin one on 8081); `--auth own` gives the password form of a host that issues its own tokens instead of the OIDC sign-in, and `--auth proxy` a project behind a same-origin proxy that signs people in and adds the token (`@eolent/core/proxy`: no OIDC client, the browser's cookies sent, the proxy's login and logout pages at `VITE_LOGIN_URL` and `VITE_LOGOUT_URL`, `/login` and `/logout` by default).
- `add` also writes `eolent-web.json` (the name, the sign-in, the API address and the version), which `upgrade` reads; commit it.
- `upgrade` is the bump of a web project: it moves the `@eolent/*` pins of `package.json` to `--eolent-version` and brings that version's template in. It renders the template at the old version (by the `add` of that published `@eolent/web`, through `npm exec`, so it needs the npm registry or the mirror of the project's `.npmrc`) and at the new one, and for each file: one the project never edited is replaced, one the new template adds is written, one the project edited is left and listed with the template's change as a diff, and one the new template removes is listed, never deleted. `package-lock.json` is left to `npm install`. The old version is `--from`, else the one in `eolent-web.json`, else the pins; when it equals the target (pins moved by hand) the command changes nothing and exits 2, asking for `--from`. A project made before `eolent-web.json` passes `--name`, `--auth` and `--api-url` once. Nothing is written unless both renderings and the comparison succeed. If writing stops partway (a file that cannot be written), run the same command again: `eolent-web.json` is written last, so the rerun starts from the same old version and finishes the rest.
- The web project's `npm test` first runs `scripts/check-screens.mjs`: it fails on a screen in `src/` with a `className`, `class` or `style` attribute, an import of Tailwind, tailwind-merge or class-variance-authority, or a plain description list or table (`dl`, `dt`, `dd`, `table`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td`), which the kit does not style; use `DetailList` and `Detail`, `RecordFields` or `RecordSection`, or `DataGrid` and the `Table` parts. Tests and `src/generated` are not checked. When `upgrade` finds such screens in the project, it writes the `test` script with `check-screens.mjs --report` (the check lists them and passes, so the upgrade does not leave the tests failing), lists them as a step with the status `left` and the action `check`, and exits 3; remove `--report` after moving the last one.
- `sync` copies the host's OpenAPI description to `web/openapi/v1.json` and regenerates the typed client (`npm run api:generate`); run `npm install` in the web project first.
- `screens` writes an entity's list, create form, detail, texts and tests into `src/modules/<module>/` and registers them in the module and in `src/modules/index.ts`. It reads an entity definition, the JSON file `definition.schema.json` of this package describes, which the backend's command line writes: the API path, the id parameter and the operation ids come from it, because each backend names them its own way. A file that exists with other content stops the command before anything is written; a repeat changes nothing.
- `collection-action` adds a button for an action on the whole collection (`POST /api/v1/<plural>/actions/<route>`, hub plan collection-actions-and-failure-kinds, decision 3) to the list page `screens` wrote for the entity: a `CollectionAction` of `@eolent/shell` at the marker `{/* eolent:collection-actions */}` in the page's `actions` (labelled from the module's texts, shown to whoever holds `<Module>.<Plural>.<Verb>`, reloading the list after a success), and its two texts (`<module>.<entity>.<verb>` and `.done`, in English and Czech; the Czech ones are the English words until someone translates them). `--body empty` sends `{}` for a request whose properties are all optional. A page without the marker (written by an earlier version) is left as it is and the command says so; a repeat changes nothing. The command line calls it from `action add --collection --ui`.
- A list screen is a `ListPage` of `@eolent/shell` (`useListPage`), whose grid sorts and filters by what the list operation declares (`x-eolent-sortable`, `x-eolent-filterable`), which `sync` writes into `src/generated/lists.ts`, with a "Created" column; the sort and the filters are in the address. A project written by an earlier version takes the new `scripts/generate-api.mjs` of the template first (`screens` says so). The sections under a record stay plain tables.
- The open record is a `RecordSection` of `@eolent/shell`: its fields as text, each formatted by its type, _Edit_ for a person with the update permission (the same fields as a form, in place) and _Remove_ in the header. One field description (`use<Entity>Specs`) serves the create form, the read view and the edit form; a reference is a `picker` field there, and the open record shows the name of the record it refers to, as a link where the person may read it (version 2). An entity without an update never shows an input. Screens written before stay as they are.
- Definition **version 2** (both command lines write it from this release on; version 1 still reads as before):
  - A string field may have `values`, the codes of a fixed list the code relies on (a status: `Open`, `InProgress`, `Closed`), and a `default`. The form shows a select, each value has a label in the texts (`<module>.<entity>.value.<field>.<Value>`, in English its words, in Czech to translate), the list shows the label, and a new record starts at the default. A list a tenant manages (a category) is an entity of its own with a reference, not values.
  - Such a list is a **lookup**: `lookup: true` on its definition (required fields `code`, `name`, which names a row, and `sortOrder`) and on the reference's target. A reference to a lookup is picked with a select of all its rows (one page, sorted by `sortOrder`) instead of the search picker, and a lookup's page gets no section of the records that name it.
  - A reference's target carries its `plural`: the list shows the name of the referred record (one read per distinct id), as a link to its page, or as plain text for a person without its Read permission.
  - `screens` reads the module's other definitions in the same folder. Under the detail of an entity go the sections of the entities that refer to it (the comments of a ticket): their list filtered by the reference, a form that adds one to the open record, and Remove where they have a delete, each under its permission. A section is its own file (`<parent>-<children>.tsx`) with its test, written once both entities have screens, whichever comes first, and placed at the markers of the parent's page (among the `related` parts of its `RecordSection`; in a page written by an earlier version, under its detail). A page without the markers (written by version 1, or edited) is left as it is, and the report says which two lines to add.

- **Owned entities** (version 2, hub ADR 0034, `entity add --owned person|department`): the definition has an `owner` block `{ "rule": "person" | "department", "readAllPermission": "ReadAll", "writeAllPermission": "WriteAll" }` (the last parts of `<Module>.<Plural>.ReadAll` and `.WriteAll`; the second is optional). The owner's property (`ownerUserId` for a person, `departmentId` for a department) is not one of the user's fields: it may stay in `fields` (a backend that wrote it before the block existed) or be left out, and the screens take it from the block. The page then has an owner column (a person's name where `Identity.Users.Read` is held, else the id; a department's name), a _Mine_ and _All_ choice in the toolbar for a person who holds ReadAll (a person-owned list also needs the caller's own user id, `userId` of `me/access`, else the choice is left out), the owner read-only on a person-owned record, and for a department a picker in the forms (the caller's departments from `me/departments`, every active department for a person with WriteAll and `Identity.Departments.Read`; a change of the department is read-only without WriteAll). _Mine_ cuts the rows of each loaded page in the browser, because the list operations declare no filter on the owner. The module gets one shared `owners.tsx`. A section of children under an owned parent does not name the child's department.

Every command takes `--json` (one report on stdout: `{ command, ok, dryRun, steps, error, next }`) and `--dry-run`. Exit codes: 0 done, 1 a step failed, 2 the command line is wrong, 3 (`upgrade`) done but edited files were left for a hand merge, or screens are listed to move (their steps have the status `left`).

## API

### `@eolent/web`

- `main` (function): runs the command line with the given arguments and answers its exit code.
- `addWeb` (function): writes the web project into a folder (`"written"`), or leaves an existing one alone (`"exists"`).
- `webFiles` (function): the files of the web project, by path, without writing them.
- `WebOptions` (interface): the name, the Eolent version, the API URL and the sign-in of a web project.
- `screenFiles` (function): the screen files of an entity, by path inside its module's folder.
- `moduleFolder` (function): the folder of a module under `src/modules` (`work-orders` for `WorkOrders`).
- `moduleIndex` (function): the `index.ts` of a new module, with no entity yet.
- `registerInModule` (function): a module's `index.ts` with an entity's routes, menu, search and messages added (unchanged when they are there).
- `registerModule` (function): `src/modules/index.ts` with a module registered (unchanged when it is there).
- `parseDefinition` (function): reads and checks an entity definition; the error names the first problem.
- `displayOf` (function): the field that names a row: the first required text field, else the first text field.
- `EntityDefinition` (interface): an entity definition, as `definition.schema.json` describes it.
- `FieldDefinition` (interface): one field of an entity definition.
- `FieldType` (type): the types a field can have.
- `OwnerDefinition` (interface): the `owner` block of a definition: `rule`, `readAllPermission`, `writeAllPermission`.
- `OwnerRule` (type): `person` or `department`.
- `ReferenceTargetDefinition` (interface): the entity a reference field points at, as its picker needs it.
