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

## API

### `@eolent/parties`

- `MissingClientError` (class): Thrown when a screen of the module is used without its client: a wiring mistake, never "no data".
- `PartiesClientProvider` (function): Gives the screens of the module the client of the backend (`createErpClient`).
- `useClient` (function): The client of the nearest provider.
- `CompaniesPage` (function): The companies of the tenant: a searchable list with a state filter, the form of a new company, and the detail of the selected one.
- `MembershipsPage` (function): The memberships: who works where, in force today or in the whole history, with the form of a new one and the end and reopen of an existing one.
- `partiesMessages` (value): The texts of the Parties screens, by culture; every key starts with `parties.` (register them with `createMessageCatalog().register("parties", partiesMessages)`).
- `partiesModule` (function): The frontend module of Parties: six routes (the companies and people pages also at `/companies/:id` and `/people/:id`, which open one record), four menu entries and the searches of companies and people for the "Go to" palette, with the permissions of the backend manifest (`Parties.*`). Register it with `registry.register(partiesModule())`, give the shell a `PartiesClientProvider`, and register `partiesMessages` in the message catalog.
- `PeoplePage` (function): The people of the tenant: a searchable list, the form of a new person (a namesake needs a confirmation by someone who may give it), and the detail of the selected one.
- `RelationshipNamesPage` (function): The relationship names of the tenant (owner, employee, ...): the list with the deactivated ones, a new name, a rename, deactivate and reactivate, and the starting set.
- `CompanyResponse` (type): A company as the API shows it (`GET /api/v1/companies/{companyId}`).
- `MembershipResponse` (type): A membership as the API shows it.
- `PersonResponse` (type): A person as the API shows it.
- `RelationshipNameResponse` (type): A relationship name as the API shows it.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
