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
```

- `add` writes the web project into `web` (or `--web`): the same files `dotnet new eolent-web` writes. A folder that is already a web project is left alone; a folder with other files is refused. `--api-url` is where the development server proxies `/api` and `/openapi` (the .NET host listens on 5000, a Kotlin one on 8081); `--auth own` gives the password form of a host that issues its own tokens instead of the OIDC sign-in, and `--auth proxy` a project behind a same-origin proxy that signs people in and adds the token (`@eolent/core/proxy`: no OIDC client, the browser's cookies sent, the proxy's login and logout pages at `VITE_LOGIN_URL` and `VITE_LOGOUT_URL`, `/login` and `/logout` by default).
- `sync` copies the host's OpenAPI description to `web/openapi/v1.json` and regenerates the typed client (`npm run api:generate`); run `npm install` in the web project first.
- `screens` writes an entity's list, create form, detail, texts and tests into `src/modules/<module>/` and registers them in the module and in `src/modules/index.ts`. It reads an entity definition, the JSON file `definition.schema.json` of this package describes, which the backend's command line writes: the API path, the id parameter and the operation ids come from it, because each backend names them its own way. A file that exists with other content stops the command before anything is written; a repeat changes nothing.

Every command takes `--json` (one report on stdout: `{ command, ok, dryRun, steps, error, next }`) and `--dry-run`. Exit codes: 0 done, 1 a step failed, 2 the command line is wrong.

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
- `ReferenceTargetDefinition` (interface): the entity a reference field points at, as its picker needs it.
