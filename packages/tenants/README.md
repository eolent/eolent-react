# @eolent/tenants

The screens of the Tenants module, for the people who run the installation (host operators): the tenants with their state, a new tenant with its first administrator, rename, suspend and reactivate, and inviting a further administrator. It is a frontend module for the Eolent shell: it brings its routes, menu entry and permissions (the names of the backend manifest), and its texts in English and Czech. Only a person who holds the host permissions `Tenants.Tenants.*` sees it.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/tenants
```

```tsx
import { TenantsClientProvider, tenantsMessages, tenantsModule } from "@eolent/tenants";

registry.register(tenantsModule());
catalog.register("tenants", tenantsMessages);
// <TenantsClientProvider client={client}> around the shell: the client of `createClient` from @eolent/api-client
```

## API

### `@eolent/tenants`

- `MissingClientError` (class): Thrown when a screen of the module is used without its client: a wiring mistake, never "no data".
- `TenantsClientProvider` (function): Gives the screens of the module the client of the backend (`createClient` of `@eolent/api-client`: the operations of the platform modules are the same in every host).
- `useClient` (function): The client of the nearest provider.
- `tenantsLanguages` (value): The other languages of the Tenants screens, one lazy file each (`messages.de.ts`, ...; German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese, Simplified Chinese): register with `catalog.register("tenants", { ...tenantsMessages, ...tenantsLanguages })`; a language is fetched when it is chosen and shows English if it cannot be.
- `tenantsMessages` (value): The texts of the Tenants screens, by culture; every key starts with `tenants.` (register them with `createMessageCatalog().register("tenants", tenantsMessages)`).
- `tenantsModule` (function): The frontend module of Tenants, for the people who run the installation: the list (`/tenants`) and one tenant (`/tenants/:id`), the menu entry in the group Host, the create action and the search of tenants for the "Go to" palette, with the host permissions of the backend manifest (`Tenants.Tenants.*`), which only a host principal can hold: nobody else sees any of it. Register it with `registry.register(tenantsModule())`, give the shell a `TenantsClientProvider`, and register `tenantsMessages` in the message catalog.
- `TenantsPage` (function): The tenants of the installation (the screen of a host operator): a searchable list with a state filter, the form of a new tenant, and the detail of the selected one (`/tenants/<id>`), a `RecordSection`: the state beside the name, _Suspend tenant_ (asks first) or _Reactivate tenant_, _Edit_ for the slug and the name, the tenant id with a copy button and why it matters, and _Invite administrator_ as a related part.
- `TenantResponse` (type): A tenant as the API shows it (`GET /api/v1/tenants/{tenantId}`).

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
