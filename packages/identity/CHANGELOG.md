# @eolent/identity

## 0.2.0-alpha.20

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.19

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.18

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.17

### Patch Changes

- Fixes 0.2.0-alpha.16: `PersonPicker` calls the names-only lookup of people at its new path, `GET /api/v1/user-lookup` (it was `GET /api/v1/people`, which collided with the Parties module's `people` resource). Operation, permission and items are unchanged. `PersonPicker` needs a backend at 0.2.0-alpha.17 or later; 0.2.0-alpha.16 stays published with the old path: use 0.2.0-alpha.17.

## 0.2.0-alpha.16

### Minor Changes

- Languages plan, step L4: the shell and the Identity, Tenants, Audit, Jobs, Settings and Webhooks screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese (machine drafts, unreviewed). Each language is its own lazy file (`messages.de.ts`, `shell-messages.de.ts`, ...): the packages export `identityLanguages` and the like next to `identityMessages`, and an application registers `{ ...identityMessages, ...identityLanguages }`; `registerPlatformModule` takes both. The web template registers them and the sign-in form has its two texts in all twelve languages. The tests check every file against English (keys, named arguments, plural forms).

### Patch Changes

- The description of the platform (`openapi/platform.v1.json`, and the copy of the whole sample description `openapi/v1.json` it is taken from) holds the names-only lookup of people, `GET /api/v1/people` (`identityPeopleList`, permission `Identity.People.Read`, which every active user holds through the Everyone role): an id and a display name (null for a person with no name) for each active user of the tenant, searchable by `q`. The generated types follow. `@eolent/identity` gets `PersonPicker`, a combobox over that lookup for an owner or an assignee field: it searches the name as the user types (20 people at most, after a short pause), returns the id of the chosen person and shows their name ("(no name)" and the start of the id for a person with none), and draws the `fallback` it is given, nothing by default, for a caller who does not hold the permission. The sample application's copy and types change the same way and are never published.

## 0.2.0-alpha.15

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.14

### Minor Changes

- The optional new address of _Reset sign-in_ is offered to a caller who holds `Identity.Users.ResetSignIn.NewAddress`, not to one who holds both `Identity.Roles.Grant` and `Identity.Users.AssignRoles`. The server decides; the field is a convenience, not protection. The roles screens list the new permission from the API, with no change.
- A select filter of a `DataGrid` column can word its empty first option itself: `filter: { kind: "select", options, anyLabel }` (default: the grid's `labels.any`). The users list uses it for the "Awaiting a move" filter, which now reads "Any" (Czech "Jakékoli") instead of "Any state".

## 0.2.0-alpha.13

### Minor Changes

- The departments screens (own records, hub ADR 0034): `DepartmentsPage` registers `/departments` and `/departments/:id` (menu entry in the group Administration, order 82, `Identity.Departments.Read`; a create action with `Identity.Departments.Create`; a search for the "Go to" palette). The detail renames, deactivates (asks first) and reactivates a department, and lists its members with _Remove_ and a picker of the tenant's users to add one. English and Czech texts.
- The users screen shows who is awaiting a move to a new identity provider: an _Awaiting move_ column and filter (`filter[awaitingMove]`) and the field on the open user. _Reset sign-in_ (`POST /api/v1/users/{userId}/actions/reset-sign-in`, permission `Identity.Users.ResetSignIn`, not offered for a disabled user) asks first and says plainly that whoever controls the e-mail address can then sign in as that person; a caller who holds `Identity.Roles.Grant` and `Identity.Users.AssignRoles` can type a new address, and a refusal is shown as the backend words it. English and Czech texts.

## 0.2.0-alpha.12

### Minor Changes

- Every `ListPage` has _Export to Excel_: an `.xlsx` file with every row of the list as it is filtered, searched and sorted, and the columns shown. Dates, numbers and yes/no are typed cells. The file is made in the browser from the list's own `load`, so it holds only what the person may read. A list of more than 10,000 rows (`exportLimit`) asks before it exports the first ones; a long export shows its progress and can be cancelled; `exportable: false` takes the button away.

  **For the screens of an application** (the button is there without any change): use `...pageParameters(query, 25)` for `limit` and `cursor` in `load`, so an export reads 200 rows a call and knows how many there are; give a column drawn as a badge or a linked record a `value`, otherwise the file has its raw property (an id). Newly generated screens use `pageParameters` already.

  **For a design system of your own:** `DataGrid` has the optional `onVisibleColumnsChange`; without it an export holds every column.

## 0.2.0-alpha.11

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.10

### Minor Changes

- The details of a user and a role are `RecordSection`s (record page plan, L2d): they open as a read view with _Edit_ in place, _Disable user_, _Enable user_ and _Delete role_ are in the header and report in a toast, and the roles of a user and the permissions of a role are related parts instead of tabs. In `@eolent/shell`, `RelatedPart.render` gets a second argument, `changed`, for a part that changes the record itself; `RecordUpdate.shown` leaves out _Edit_ for a record that cannot be edited; and while the form is open the related parts are not rendered and the actions are disabled, so a read they cause cannot replace what was typed.

### Patch Changes

- `useGridQuery` takes `searchable: true` for a list whose operation takes a search `q`: the search is kept in the address beside the sort and the filters (`?q=...`, typing replaces the history entry), `search` and `onSearchChange` feed the search box, `apiQuery` goes into the `query` option of the call, and `key`, `filtered` and `clear` cover it. The users and tenants lists use it instead of their own `useSearchState({ q })`; their addresses are unchanged.
- The users and roles screens are `ListPage`s (list page plan L1d). `ListPage` gains `dialogs` (a create form, always mounted), `gridLabels` (a screen's own wording of a grid label, such as "Any state") and `ListPageControls` (`reload`, `setSelected`), which `detail` and `dialogs` receive to change the list after an action. The search box of every `ListPage` is now a plain text box (`type="text"`, as the screens had it), so its role is `textbox`, no longer `searchbox`: a test or a selector that finds it by role looks for `textbox`. (`ListPage` is new in this release, so no released screen had the other role.) The identity screens look the same; their own grid and clear-filters texts are gone, the shell's read the same.

## 0.2.0-alpha.9

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.8

### Patch Changes

- No change of its own; released in lockstep with `Eolent.*` 0.2.0-alpha.8.

## 0.2.0-alpha.7

### Patch Changes

- No change of its own; released in lockstep with `Eolent.*` 0.2.0-alpha.7.

## 0.2.0-alpha.6

### Minor Changes

- **Breaking: old filter links stop filtering** (`?status=disabled` becomes `?filter[status]=disabled`), and the message key `identity.filter.status` is removed. The users and roles lists are a `DataGrid`. Users: the state filter moved into the header of its column, a "Created" column sorts the list, and the sort and the state are in the address as the API names them (`?sort=-createdAt&filter[status]=disabled`; the older `?status=disabled` links no longer filter); the search by name or e-mail stays above the list. Roles: a "Created" column sorts the list (the roles declare no filter). New texts `identity.field.createdAt` and `identity.grid.*`; `identity.filter.status` is gone.
- **Breaking: an application must list `@eolent/ui` in its own dependencies.** `@eolent/ui` is now a peer dependency of the screen packages (`>=0.2.0-alpha.0 <0.3.0`, one Eolent minor) instead of a dependency, so an application swaps in its own implementation of the `@eolent/ui` contract with the package alias alone, without an `overrides` block, and gets one copy of the kit. An application that installs `@eolent/shell` must have `@eolent/ui` in its own dependencies (the web template and the samples already do). A company's implementation is versioned inside the Eolent minor it implements (`docs/design-system.md`).

### Patch Changes

- The users and roles screens draw only with the parts of the `@eolent/ui` contract (DS1d of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand identity screens. Nothing looks or behaves differently with the default kit. A class attribute or a styling import in `packages/identity/src` now fails the lint.

## 0.2.0-alpha.5

### Patch Changes

- React lint rules are enforced (zero warnings); the code of this package follows them, with no change to its API or behaviour. Released in lockstep with `Eolent.*` 0.2.0-alpha.5 and the first release of `@eolent/web`.

## 0.2.0-alpha.4

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.4 (no change in this package). The .NET release gives each clone of the reference identity provider its own Docker Compose project, so a reset in one clone no longer deletes another clone's data.

## 0.2.0-alpha.3

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.3 (no change in this package). The .NET release changes the command line tool for agents (migrations restore a stale host, `add_entity` takes a reference field) and `Eolent.Architecture` (no NetArchTest.Rules).

## 0.2.0-alpha.2

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.2 (no change in this package). The .NET release fixes the `eolent` MCP server's restores with NuGet's signature check on and pins old transitive packages to supported versions.

## 0.2.0-alpha.1

### Minor Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.1 (no change in this package). `@eolent/parties` and `@eolent/invoicing` are no longer published from this repository: their 0.2.0-alpha.1 comes from `eolent-parties-react` and `eolent-invoicing-react` (hub ADR 0013).

## 0.1.0-alpha.2

### Patch Changes

- Released in lockstep with `Eolent.*` 0.1.0-alpha.2 (no change in this package).

## 0.1.0-alpha.1

### Minor Changes

- eed76f9: The Identity screens gain the roles: the list, a new role, the detail at `/roles/<id>` (rename with the version precondition, delete after a question), and the grid of permissions built from the catalogue (a tick is a grant and an untick a removal, one call each, applied at once and put back when the backend refuses; the tenant administrator role is shown with everything ticked and cannot be changed). Removals answer 204 with no body: the screens now tell a removal that went through from a refused one by the call's own result.
- f664353: New package: the Identity screens as a frontend module for the shell. This first release has the users of a tenant: the list with a search and a state filter, the invitation, the detail at `/users/<id>` (rename with the version precondition, the roles of the user, disable and enable), the search of users in the "Go to" palette, and English and Czech texts. The roles screens follow.

### Patch Changes

- Updated dependencies [e9ac85a]
- Updated dependencies [308ecf3]
- Updated dependencies [0b2eb74]
- Updated dependencies [3808e18]
- Updated dependencies [268d018]
- Updated dependencies [8fe4adc]
- Updated dependencies [7c115ed]
- Updated dependencies [2426fdd]
- Updated dependencies [06521bf]
- Updated dependencies [722553c]
- Updated dependencies [dda45f8]
- Updated dependencies [1f5880f]
- Updated dependencies [8a55700]
- Updated dependencies [cc2e6cd]
- Updated dependencies [d9bbe03]
- Updated dependencies [cd52f32]
- Updated dependencies [4053db5]
- Updated dependencies [69b49f5]
- Updated dependencies [ff743e0]
- Updated dependencies [124817d]
- Updated dependencies [64bd24d]
- Updated dependencies [0f58ce4]
- Updated dependencies [198b5c2]
- Updated dependencies [b34976b]
- Updated dependencies [2ca183e]
- Updated dependencies [9ad8a1f]
- Updated dependencies [21918d2]
- Updated dependencies [10a69a1]
- Updated dependencies [29c4ca5]
- Updated dependencies [9628e35]
- Updated dependencies [f00a1b7]
- Updated dependencies [b306869]
- Updated dependencies [6a7e35a]
- Updated dependencies [40953cf]
- Updated dependencies [8eea117]
- Updated dependencies [c5db28e]
- Updated dependencies [91297ed]
- Updated dependencies [530b642]
- Updated dependencies [b55e159]
- Updated dependencies [68b3800]
- Updated dependencies [e41016d]
- Updated dependencies [ecf8f78]
  - @eolent/api-client@0.1.0-alpha.1
  - @eolent/ui@0.1.0-alpha.1
  - @eolent/shell@0.1.0-alpha.1
  - @eolent/core@0.1.0-alpha.1
