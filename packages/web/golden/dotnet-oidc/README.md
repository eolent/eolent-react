# Golden (web)

The web project of an Eolent application: Vite and React on the Eolent kit (`@eolent/shell`, `core`, `ui`, `api-client`). It signs the person in at your identity provider (authorization code with PKCE), asks the host what the person may do (`GET /api/v1/me/access`) and shows the modules you register in `src/modules/index.ts`.

```bash
npm install
cp .env.example .env.local        # the issuer, the client and the scopes of your identity provider
eolent web sync                   # the host's OpenAPI description -> openapi/v1.json -> the typed client (run from the solution folder)
npm run dev                       # http://localhost:5173, proxying /api to the host at http://localhost:5000
```

The screens of the platform are in it from the start, each for the people who hold its permission and in English and Czech: **Users** and **Roles** (`@eolent/identity`: invite, disable, give a role, decide which permissions a role holds), the **Audit log** (`@eolent/audit`) and, for a host operator, **Tenants** (`@eolent/tenants`). They are registered at the end of `src/modules/index.ts` after your own modules; if a screen of yours has one of their paths, theirs is skipped with a warning in the browser's console. They are typed with the kit's own description of the platform operations, which `npm run typecheck` of the checks that generate this project compare with the host's; delete a registration line to leave one out.

Screens for an entity: `eolent entity add <Entity> --module <Module> --ui` (from the solution folder). Checks: `npm run typecheck`, `npm test`, `npm run build`.

A list screen is a `ListPage` of `@eolent/shell` (or `useListPage` when its actions need the list), as the generated screens are: filters are column filters on the properties the list operation declares (`src/generated/lists.ts`), a search box is `searchable` when the operation takes `q`, and the screen's `load` then passes `query.q` in its call, a filter that is not a column goes in `toolbar`, a page action goes in `actions` and reports its outcome in a toast (`useChange().run(call, { failure: "toast" })`), never inside the page. Do not compose a `Page`, a `Toolbar`, `useList` and a `DataGrid` by hand for a list.

The open record of a list is a `RecordSection` of `@eolent/shell`, as in the generated screens: the record as text first, and _Edit_ turns the same fields into a form in place. Describe each field once (`FieldSpec`): `display` says how its value is shown (`date`, `datetime`, `number`, `money`, `badge`, `code`, `link`, `record`), `type` or `picker` how it is typed; `readOnly` is never typed, `secret` never shown back. The state goes in `stateField`, the buttons of the record in `actions`, the one that cannot be taken back in `remove` with its question (`ask`), other lists about the record in `related`, each with its read permission, and `onChanged` reloads the list. It sends only what changed, with `If-Match`, says when someone else changed the record meanwhile, and asks before typed text is lost. Do not write the form, a `DetailList` or a disabled form by hand for a record.

An outside service (an address lookup, a register, another company system) is called through an operation of your module, so the host keeps the credential, the permission and the audit. A screen calls one from the browser only when the service needs no secret, the host does not trust the answer, and the service accepts calls from this site: then with `createServiceClient` of `@eolent/api-client`, never with the Eolent client or its token, and with the service's origin in `WEB_CONNECT_ORIGINS` of the web image (space-separated `https://` origins, no wildcard; `scripts/start-web.sh` checks them and the Caddyfile adds them to `connect-src`). The value takes effect only when the image starts with its own command; a `command:` that replaces it skips the check and leaves `connect-src` without the origins. `EOLENT_CONNECT_EXTRA` is the script's own output to the Caddyfile: do not set it yourself, because a value set outside the script reaches the policy unchecked. A deployment kit passes the variable to the web service; one that does not needs it added to the service's `environment:`.

With the reference identity provider of eolent-dotnet (`deploy/reference-idp`), `./web-env.sh > <this folder>/.env.local` writes the three settings.
