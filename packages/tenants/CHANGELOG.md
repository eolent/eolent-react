# @eolent/tenants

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

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.16

### Minor Changes

- Languages plan, step L4: the Tenants screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese (machine drafts, unreviewed). Each language is its own lazy file (`messages.de.ts`, ...); the package exports `tenantsLanguages` next to its messages, and an application registers `{ ...tenantsMessages, ...tenantsLanguages }`. The tests check every file against English (keys, named arguments, plural forms).

## 0.2.0-alpha.15

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.14

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.13

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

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

- The tenant detail is a `RecordSection` (record page plan, L2d): it opens as a read view with the state beside the name, _Suspend tenant_ (asks first) or _Reactivate tenant_ in the header with a toast, _Edit_ for the slug and the name in place, and _Invite administrator_ as a related part instead of the three tabs. The tenant id keeps its copy button and the reason it matters: in `@eolent/shell`, the read view now shows a `readOnly` field's `help` under its value. While the form is open, a `readOnly` field is shown as the read view shows it (a date in the user's culture), no longer as the raw value; `Fields` takes the loaded `record` for that.

### Patch Changes

- One web build works against single-tenant and multi-tenant deployments (hub ADR 0017). `Access` has `tenancy` (`single` or `multi`, read from `GET /api/v1/me/access`; a missing or unknown value is `multi`, so older backends behave as before) and `isSingleTenant`, and a route, menu item, create entry or search can say `multiTenantOnly: true`: a `single` deployment never shows it. The host screens (tenants, host jobs, host settings, host webhooks) are marked, and the shell shows no tenant name in a single-tenant deployment.
- `useGridQuery` takes `searchable: true` for a list whose operation takes a search `q`: the search is kept in the address beside the sort and the filters (`?q=...`, typing replaces the history entry), `search` and `onSearchChange` feed the search box, `apiQuery` goes into the `query` option of the call, and `key`, `filtered` and `clear` cover it. The users and tenants lists use it instead of their own `useSearchState({ q })`; their addresses are unchanged.
- The tenants screen is a `ListPage` (list page plan L1d). It looks the same; its own grid, clear-filters and load-more texts are gone, the shell's read the same. The search now waits for a pause in typing (300 ms) before it reaches the address and the list, instead of sending every keystroke.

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

- **Breaking: old filter links stop filtering** (`?status=suspended` becomes `?filter[status]=suspended`), and the message key `tenants.filter.status` is removed. The tenants list is a `DataGrid`: the state filter moved into the header of its column, a "Created" column sorts the list, and the sort and the state are in the address as the API names them (`?sort=-createdAt&filter[status]=suspended`; the older `?status=suspended` links no longer filter). The search by name or slug stays above the list. New texts `tenants.grid.*`; `tenants.filter.status` is gone.
- **Breaking: an application must list `@eolent/ui` in its own dependencies.** `@eolent/ui` is now a peer dependency of the screen packages (`>=0.2.0-alpha.0 <0.3.0`, one Eolent minor) instead of a dependency, so an application swaps in its own implementation of the `@eolent/ui` contract with the package alias alone, without an `overrides` block, and gets one copy of the kit. An application that installs `@eolent/shell` must have `@eolent/ui` in its own dependencies (the web template and the samples already do). A company's implementation is versioned inside the Eolent minor it implements (`docs/design-system.md`).

### Patch Changes

- The tenants screens draw only with the parts of the `@eolent/ui` contract (DS1e of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand tenants screens. Nothing looks or behaves differently with the default kit. A class attribute or a styling import in `packages/tenants/src` now fails the lint.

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

- 00ed2df: New package: the Tenants screens for the people who run the installation, as a frontend module for the shell: the list of tenants (search, state filter), a new tenant with its first administrator, the detail at `/tenants/<id>` with the tenant id and a button that copies it (the identity provider must put it into the tokens of the tenant's people), rename with the version precondition, inviting a further administrator, and suspend (after a question) and reactivate. English and Czech texts. Only a person who holds the host permissions sees any of it.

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
