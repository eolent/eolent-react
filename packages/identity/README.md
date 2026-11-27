# @eolent/identity

The screens of the Identity module: the users of a tenant (invite, rename, disable and enable, their roles) and its roles (with the permissions each holds). It is a frontend module for the Eolent shell: it brings its routes, menu entries and permissions (the names of the backend manifest), and its texts in English and Czech.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/identity
```

```tsx
import { IdentityClientProvider, identityMessages, identityModule } from "@eolent/identity";

registry.register(identityModule());
catalog.register("identity", identityMessages);
// <IdentityClientProvider client={client}> around the shell: the client of `createClient` from @eolent/api-client
```

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
