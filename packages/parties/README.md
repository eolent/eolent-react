# @eolent/parties

The screens of the Parties module: companies with their addresses, people, relationship names and memberships. It is a frontend module for the Eolent shell: it brings its routes, menu entries and permissions (the names of the backend manifest), and its texts in English and Czech.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/parties
```

```tsx
import { PartiesClientProvider, partiesMessages, partiesModule } from "@eolent/parties";

registry.register(partiesModule());
catalog.register("parties", partiesMessages);
// <PartiesClientProvider client={erpClient}> around the shell
```

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
