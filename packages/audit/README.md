# @eolent/audit

The screens of the Audit module: the audit log of a tenant (who did what, when, to which record, with what outcome) with its filters, and one entry with its change set as a related part (a `RecordSection` without _Edit_). Read-only. It is a frontend module for the Eolent shell: it brings its routes, menu entry and permission (the names of the backend manifest), and its texts in English and Czech.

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

## API

### `@eolent/audit`

- `AuditClientProvider` (function): Gives the screens of the module the client of the backend (`createClient` of `@eolent/api-client`: the operations of the platform modules are the same in every host).
- `MissingClientError` (class): Thrown when a screen of the module is used without its client: a wiring mistake, never "no data".
- `useClient` (function): The client of the nearest provider.
- `AuditPage` (function): The audit log of the tenant, newest first, with its filters in the address, and one entry (`/audit-logs/<id>`) with its change set. Read-only.
- `auditLanguages` (value): The other languages of the Audit screens, one lazy file each (`messages.de.ts`, ...; German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese, Simplified Chinese): register with `catalog.register("audit", { ...auditMessages, ...auditLanguages })`; a language is fetched when it is chosen and shows English if it cannot be.
- `auditMessages` (value): The texts of the Audit screens, by culture; every key starts with `audit.` (register them with `createMessageCatalog().register("audit", auditMessages)`).
- `auditModule` (function): The frontend module of Audit: the log (`/audit-logs`) and one entry (`/audit-logs/:id`), and a menu entry in the group Administration, with the permission of the backend manifest (`Audit.AuditLogs.Read`). The screens are read-only. Register it with `registry.register(auditModule())`, give the shell an `AuditClientProvider`, and register `auditMessages` in the message catalog.
- `AuditActor` (interface): A person or a system that acted: `type` is `user`, `agent`, `system` or `host`, and `id` names it when it has an id.
- `AuditChange` (interface): One property of an entry's change set: its path, the old and the new value, or `redacted` when the value is secret and was not recorded (spec/audit.md section 2).
- `AuditEntry` (interface): An audit entry as the screens read it. The description types `actor`, `resource` and `changes` as free objects (the contract, `spec/audit-entry.schema.json`, is the authority), so the screens read them through these shapes and treat every property as optional. `count`, only on the entry of an import, is the number of records created; the list shows it beside the operation and the entry has a field for it.
- `AuditResource` (interface): The record an entry is about.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
