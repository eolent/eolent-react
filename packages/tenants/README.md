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

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
