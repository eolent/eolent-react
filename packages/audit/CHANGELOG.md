# @eolent/audit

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

- Languages plan, step L4: the Audit screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese (machine drafts, unreviewed). Each language is its own lazy file (`messages.de.ts`, ...); the package exports `auditLanguages` next to its messages, and an application registers `{ ...auditMessages, ...auditLanguages }`. The tests check every file against English (keys, named arguments, plural forms).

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

- The open audit entry is a `RecordSection` (record page plan, L2d): the outcome beside the title, the ids with a copy button, the record's type and id as two fields, and the change set as a related part. The text `audit.close` is gone (the button is the shell's). In `@eolent/shell`, `fields` of `RecordSection` may be a function of the loaded record, for a record that decides which fields it has or how one is shown.

### Patch Changes

- `ListPage` and `useListPage` (list page plan L1c): a list page in one fixed layout (title and page actions, search box, toolbar filters and _Clear filters_, the list's problem, the grid, _Load more_, the open record), with the sort, the filters, the search and the open record in the address. New shell texts `shell.list.search` and `shell.list.more` (English and Czech). The audit log is the first screen built on it; its own grid and load-more texts are gone, the shell's are used.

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

- **Breaking: old filter links stop filtering** (`?outcome=denied` becomes `?filter[outcome]=denied`). The audit log list is a `DataGrid`: sort by time (newest first by default), a filter in the header of each column, and the sort and filters in the address as the API names them (`?sort=occurredAt&filter[outcome]=denied`; the older `?outcome=denied` links no longer filter). The record id and the trace id are columns now (hidden at first; the columns menu shows them). `DataGrid` range filters take `type: "datetime"` for a date and a time to the minute, and a column can start hidden (`initiallyHidden`).
- **Breaking: an application must list `@eolent/ui` in its own dependencies.** `@eolent/ui` is now a peer dependency of the screen packages (`>=0.2.0-alpha.0 <0.3.0`, one Eolent minor) instead of a dependency, so an application swaps in its own implementation of the `@eolent/ui` contract with the package alias alone, without an `overrides` block, and gets one copy of the kit. An application that installs `@eolent/shell` must have `@eolent/ui` in its own dependencies (the web template and the samples already do). A company's implementation is versioned inside the Eolent minor it implements (`docs/design-system.md`).

### Patch Changes

- The audit screens draw only with the parts of the `@eolent/ui` contract (DS1f of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand audit screens. Nothing looks different with the default kit. One change in the markup: the open entry is now a `<section>` named by its heading (a region for assistive technology), where it was a plain `<div>`, as in the identity and tenants screens. A class attribute or a styling import in `packages/audit/src` now fails the lint.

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

- 639b4ee: New package: the Audit screens as a frontend module for the shell: the audit log of a tenant, newest first, with filters kept in the address (time from and to, outcome, kind, operation, record type and id, person, trace id), and one entry at `/audit-logs/<id>` with its fields and its change set (a secret value is shown as changed, never with its value). Read-only; English and Czech texts.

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
