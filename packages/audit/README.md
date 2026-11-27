# @eolent/audit

The screens of the Audit module: the audit log of a tenant (who did what, when, to which record, with what outcome) with its filters, and one entry with its change set. Read-only. It is a frontend module for the Eolent shell: it brings its routes, menu entry and permission (the names of the backend manifest), and its texts in English and Czech.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/audit
```

```tsx
import { AuditClientProvider, auditMessages, auditModule } from "@eolent/audit";

registry.register(auditModule());
catalog.register("audit", auditMessages);
// <AuditClientProvider client={client}> around the shell: the client of `createClient` from @eolent/api-client
```

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
