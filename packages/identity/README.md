# @eolent/identity

The screens of the Identity module: the users of a tenant (invite, rename, disable and enable, their roles) its roles (with the permissions each holds) and its departments (with their members). It is a frontend module for the Eolent shell: it brings its routes, menu entries and permissions (the names of the backend manifest), and its texts in English and Czech.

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

## Picking a person: `PersonPicker`

A module that gives work to a person (the owner of a lead, the assignee of a ticket, an approver) lets the user pick that person by name with `PersonPicker`. It is one combobox over `GET /api/v1/user-lookup` (`identityPeopleList`), the names-only lookup that needs the permission `Identity.People.Read`. Every active user of a tenant holds that permission through the built-in Everyone role, so nothing has to be granted. The lookup returns an id and a display name for each active person of the tenant, never an e-mail address, a status or a role; `GET /api/v1/users` (an administrator's list) is not used.

```tsx
import { PersonPicker } from "@eolent/identity";

// In a form: `value` is the id of the person ("" for none), `onChange` gets the id of the one picked.
<PersonPicker
  id="lead-owner"
  label="Owner"
  value={values.ownerId}
  onChange={(id) => {
    setValues({ ...values, ownerId: id });
  }}
  emptyLabel="Nobody"
  // A caller without Identity.People.Read (an agent, say) gets this in place of the picker: a read-only name the record already carries, or a typed-id input.
  fallback={(id) => <Text>{record.ownerName ?? id}</Text>}
/>;
```

- The `PersonPicker` must be inside the `IdentityClientProvider` and the shell's providers. Your module declares and grants nothing for it: the permission belongs to Identity.
- Typing searches the display name only (not case sensitive), after a short pause, 20 people at most; when more match, a hint under the box says to type more of the name. The value is the id; the box shows the name.
- A person with no name is shown as "(no name)" and the first eight characters of the id. A display name that contains `@` counts as no name for the lookup.
- The lookup cannot be asked for one person by id, so the name of the chosen person is the one the search returned. A value the picker has not seen (a record opened with an owner already set) shows "Person" and the start of the id until the search finds that person (among the first 20 of the empty search, or when the name is typed). If the record already carries the owner's name (a denormalised column of your module), show it yourself in a read view next to the picker.
- The picker draws its own label, hint and error; in a `FieldSpec` use it as the `picker`: `picker: (field) => <PersonPicker {...field} />`.
- The server alone decides what a caller may name and see. The picker is a convenience that hides a control the caller could not use; the owner of a record is still checked by the module's own endpoint.

## API

### `@eolent/identity`

- `IdentityClientProvider` (function): Gives the screens of the module the client of the backend (`createClient` of `@eolent/api-client`: the operations of the platform modules are the same in every host).
- `MissingClientError` (class): Thrown when a screen of the module is used without its client: a wiring mistake, never "no data".
- `useClient` (function): The client of the nearest provider.
- `identityLanguages` (value): The other languages of the Identity screens, one lazy file each (`messages.de.ts`, ...; German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese, Simplified Chinese): register with `catalog.register("identity", { ...identityMessages, ...identityLanguages })`; a language is fetched when it is chosen and shows English if it cannot be.
- `identityMessages` (value): The texts of the Identity screens, by culture; every key starts with `identity.` (register them with `createMessageCatalog().register("identity", identityMessages)`).
- `identityModule` (function): The frontend module of Identity: the users (the list and `/users/:id`, which opens one) the roles (`/roles`, `/roles/:id`, with the grid of permissions) and the departments (`/departments`, `/departments/:id`, with their members), their menu entries in the group Administration, the create actions and the searches for the "Go to" palette, with the permissions of the backend manifest (`Identity.*`). Register it with `registry.register(identityModule())`, give the shell an `IdentityClientProvider`, and register `identityMessages` in the message catalog.
- `PersonPicker` (function): A picker of one person of the tenant, for an owner or an assignee field: one combobox over the names-only lookup `GET /api/v1/user-lookup` (`identityPeopleList`, permission `Identity.People.Read`, held by every active user through the Everyone role). Typing searches the display name (after a short pause, 20 matches at most); the value is the id of the chosen person and the box shows their name, "(no name)" and the start of the id for a person with none. A caller without the permission gets `fallback` (a node or a function of the value; nothing by default).
- `DepartmentsPage` (function): The departments of the tenant: the list, the form of a new one (a name that is taken is shown under the field), and the detail of the selected one (`/departments/<id>`), a `RecordSection` with _Deactivate department_ (asks first; a department is never deleted) or _Reactivate department_, _Edit_ for the name, and the members as a related part: each member has _Remove_, and a picker of the users that are not members adds one (it needs `Identity.Users.Read` and `Identity.Departments.Update`).
- `RolesPage` (function): The roles of the tenant: the list, the form of a new one, and the detail of the selected one (`/roles/<id>`), a `RecordSection` with _Edit_, _Delete role_ and the grid of its permissions as a related part; the tenant administrator role and the built-in Everyone role (`isEveryone`, held by every active user, hub ADR 0038) are read-only: neither has _Edit_, _Delete role_ or a tick that can be changed, and Everyone lists the permissions it holds. The roles a user can be given do not offer Everyone.
- `UsersPage` (function): The users of the tenant: a searchable list with a state filter and an _Awaiting move_ column that filters with `filter[awaitingMove]`, the form that invites one, and the detail of the selected one (`/users/<id>`), a `RecordSection` with _Disable user_ (asks first) or _Enable user_, _Reset sign-in_ (for `Identity.Users.ResetSignIn`, not for a disabled user: it asks first and says plainly that whoever controls the e-mail address can then sign in as the person; a caller who holds `Identity.Roles.Grant` and `Identity.Users.AssignRoles`, the tenant administrator in practice, may also type a new address; a refusal is shown as the backend words it), _Edit_ for the name, and the roles as a related part (only their number without the permission to read roles).
- `DepartmentMember` (type): A member of a department as the API shows it (`GET /api/v1/departments/{departmentId}/members`): the id, the e-mail and the name of a user.
- `DepartmentResponse` (type): A department as the API shows it (`GET /api/v1/departments/{departmentId}`).
- `PermissionItem` (type): One permission of the catalogue.
- `RoleResponse` (type): A role as the API shows it (`GET /api/v1/roles/{roleId}`).
- `UserResponse` (type): A user as the API shows it (`GET /api/v1/users/{userId}`).

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
