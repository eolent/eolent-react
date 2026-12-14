# Plan: one standard list page (L1)

Status: proposed. Adds a `ListPage` to `@eolent/shell` that puts the parts a list screen already has in this kit (`Page`, `useGridQuery`, `useList`, `DataGrid`, `LoadMore`, `ProblemAlert`, the toasts) together in one fixed layout, so that a module asks for a list page instead of building one. Builds on G1 (`data-grid.md`), the platform screens (`platform-screens.md`) and the `@eolent/ui` contract (`design-system-seam.md`).

## Why

The kit has every part of a good list page, and the platform screens (users, roles, tenants, audit, jobs) use them well. But each screen puts the parts together by hand, about a hundred lines each, and nothing makes a new screen do it the same way. A screen built by an agent outside this repository shows what happens then. The pull requests list of eolent-branchyard (`web/src/modules/sources/pullrequests.tsx`):

- builds its own toolbar of `FormField` + `Select` for two values the backend declares as filterable (`state`, `projectId`), instead of column filters through `useGridQuery`, so the filters are not in the address;
- has a search field with a help text in a `Toolbar` that lines its items up at their bottom edge, so that field's label sits higher than the others;
- puts a page action (_Refresh now_) and its outcome (a status line, and a `ProblemAlert` for a refusal) inside the toolbar, where the alert takes half the width;
- keeps its search in plain state with a _Search_ button, where the platform screens search as the user types and keep `q` in the address.

None of this is a missing component. It is a missing composition, plus three small gaps that push a screen to build its own: `useGridQuery` knows no search `q`, the outcome of a page action has no fixed place, and the toolbar breaks with a help text.

## Decisions (proposed here, change by editing this file)

1. **`ListPage` in `@eolent/shell`, drawn only with the `@eolent/ui` contract.** It needs the address, the data helpers and the texts, so it belongs in the shell, like `useGridQuery`; it adds no part to the contract (decision 3 of `design-system-seam.md`), so a design system that replaces `@eolent/ui` gets it for free.
2. **A fixed layout, top to bottom:** the page title with the page actions beside it (`Page actions`); one toolbar row with the search box, any toolbar filters and _Clear filters_ while a filter is set; the problem of the list (`ProblemAlert` with retry); the grid with its column control and column filters; _Load more_. The open record and the dialogs go to `detail`, as today. A screen chooses what is in each place, never where the places are.
3. **What a screen gives:** the title, the list path's declared sortable and filterable properties (typed as `useGridQuery` takes them), a `load(query, signal)` that calls the client with the `sort`, `filter`, `q` and `cursor` it is given, the columns, `getRowId`, the record base for `useSelectedRecord`, the empty texts (nothing yet, nothing found), and optionally `actions`, `toolbar` (filters that are not a column, such as a date range the API names `issuedFrom`/`issuedTo`), `detail`, `defaultSort`. It gets back what it needs to wire actions: `reload`, the selected id and its setter. One hook, `useListPage(options)`, returns these and the element; a screen that needs nothing more uses `<ListPage {...options} />`.
4. **Search is part of the address state.** `useGridQuery` takes `searchable: true` and then keeps `q` in the address (`?q=...`) beside `sort` and `filter[...]`, gives it to `apiQuery`, counts it in `filtered` and clears it in `clear()`. The box searches as the user types, with the grid's filter delay; there is no _Search_ button. A list whose operation declares no search gets no box.
5. **A page action reports through the toast, never in the toolbar.** `useChange` already shows a success toast; this plan adds a `tone: "error"` toast for a refusal of a page action (a 409, a 429, a code host that does not answer), with the problem's title and detail. A field-level validation error stays in its form; a problem of the list itself stays above the grid (decision 2). A long-running action that wants to show a count afterwards ("3 created, 1 closed") says it in the success toast.
6. **`Toolbar` lines its items up by their control, not by their bottom edge.** A `FormField` in a toolbar keeps its help text below without moving its label: the help text is taken out of the row's alignment (it gets its own line under the row on a narrow screen). A screenshot test covers a toolbar with and without a help text.
7. **The platform screens move to it, so the kit's own screens are the examples.** Users, roles, tenants, audit, jobs (tenant and host), webhook subscriptions and the sample's widgets and gadgets lists. A screen that cannot move says why in this file; that is a gap of `ListPage`, not a reason to keep building by hand.
8. **The generated list screens are `ListPage`.** The generator of `packages/web` writes a `ListPage` with the entity's columns and the declared lists (`src/generated/lists.ts`), instead of the composition it writes today. The golden files change in the same pull request.
9. **Agents are told.** AGENTS.md of this repository and the web template's AGENTS.md say: a list screen is a `ListPage`; filters are column filters on declared properties or `toolbar` filters; actions go in `actions`, their outcome in a toast. The `eolent` plugin's skills that add a screen say the same. The lint does not enforce it (a list screen is not recognisable by its imports), but `tests/screen-styles.test.ts` already holds the look.

## Steps

**L1a, `@eolent/shell`: search in `useGridQuery`.** `searchable` option, `q` in the address and in the result, `filtered` and `clear()` cover it. The users and tenants screens drop their own `useSearchState({ q })`. Unit tests (address round trip, debounce, clear). README `## API` bullet, changeset.

**L1b, `@eolent/ui` and `@eolent/shell`: the toolbar fix and the error toast.** `Toolbar` alignment with a help text (decision 6), `ToastTone` gains `"error"`, `useChange().run` takes `{ failure: "toast" }` to show a refusal as a toast instead of in `problem`. Screenshot images updated with before and after in the pull request.

**L1c, `@eolent/shell`: `ListPage` and `useListPage`.** The component and the hook of decisions 2 and 3, English and Czech texts for its own labels (`shell.list.*`: search, clear filters, load more, nothing found), tests with the fake client: the address after a search, a sort and a filter, the empty texts, a failed page, selection. First screen: the audit log (the richest filters, G1c proved it).

**L1d, the platform screens, one pull request per package:** identity, tenants, jobs, webhooks, the sample (decision 7). Screenshots must not move except where a toolbar or an action outcome moved on purpose.

**L1e, the generated screens (`packages/web`):** decision 8, golden files with it.

**L1f, the texts for agents:** decision 9, here and in the web template; the plugin skill change is a pull request in `eolent-claude-plugin` after L1c is released.

**After a release:** eolent-branchyard's pull requests screen moves to `ListPage` (in that repository; its `state` and `projectId` become column filters, _Refresh now_ a page action). It is the check that the plan fixes what started it.

## Related, outside this repository

- **A problem title that is a key.** The branchyard screen also showed `Sources.Refresh.TooSoon.Title` as the alert's title. The .NET host answers with the key when the default culture file lacks it (`ProblemResponder`, `LocalizeOrKey`), and the module check (`ResourceChecks`) asks for `<code>.Title` only for the errors the manifest declares; a code thrown with `EolentException.Of` but not declared passes. To be raised in eolent-dotnet (and checked in eolent-kotlin): either refuse an undeclared code at start, or fall back to a generic title instead of the key. Not part of L1.

## Open points

- Whether `ListPage` should also take a create dialog (`useCreateRequest`, the header's _+ Create_ menu). Most list pages have one; this plan leaves it in `actions` and `detail` and decides after L1d shows how alike the platform screens' dialogs are.
- Lists that are not a page (a section under a record) keep `DataGrid` without the address, as G1e decided.
