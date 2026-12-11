# Plan: a real data grid for the list screens (G1)

> Note (2026-12-11): `apps/erp-sample`, `packages/parties`, `packages/invoicing` and the `e2e:erp` runs named below were deleted from this repository (add-ons out of the kernel, step 6). The modules are in `eolent-parties-react` and `eolent-invoicing-react`, and their sample application in `eolent-erp-sample-react`. This plan is kept as written.

Status: built (G1a to G1e). Replaces the hand-written tables of the list screens with one grid component that has sorting, column filters and column control, driven by the backend's declared filterable and sortable properties. Builds on R4 (the UI kit), R5 (the shell's data helpers) and the paging and filter conventions of the specification (`spec/api-conventions.md` section 5).

## Where things stand

- The "table" of `@eolent/ui` is a set of thin wrappers (`Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell`). It has no sorting, no filtering, no column control and no keyboard model.
- Each list page writes its own columns by hand (users, roles, tenants, audit entries, companies, people, memberships, invoices, the catalog lists, the generated tracker screens).
- Lists are **keyset-paged on the server** (`useList`, `LoadMore` in `@eolent/shell/data`), and filters and sorting are **server-side**: the operation declares `x-eolent-filterable` and `x-eolent-sortable`, and a property outside those lists is a validation error. The filters of a page are in the address (`useSearchState`), and an open record is in the address too (`useSelectedRecord`, `RecordLink`).
- ADR 0005 already names "TanStack Table for data grids" in the UI kit row, and lists TanStack Table (MIT) as adopted. Nothing in this repository uses it yet.

## Why not AG Grid

1. The features asked for (column filtering, sorting) are server-side here, and AG Grid's server-side row model is part of the Enterprise edition. The Community edition filters and sorts only the rows that are loaded; on a cursor-paged list that silently covers the first pages only.
2. Enterprise is a paid commercial licence. ADR 0005 rule 1 asks for permissive runtime dependencies and `allowed-licenses.json` has no entry for it; using it needs an amendment of the ADR in the hub.
3. Its own theme and CSS would sit beside the Tailwind tokens of `@eolent/ui`, against the "copied as source and owned here" approach.

The one realistic use of AG Grid Community is a fully loaded, small list with a client-side model. No screen of the kit is like that, so it is not planned. If it is ever wanted, it needs its own ADR 0005 row first.

## Decisions (made here, change by editing this file)

1. **TanStack Table, headless, behind our own component.** `DataGrid` renders into the existing `Table*` components, so the Tailwind tokens, dark mode and the look stay. No TanStack type appears in a public interface (ADR 0005 rule 3): a screen passes our own column description.
2. **The server decides.** The grid runs TanStack Table in manual mode for sorting and filtering. A column offers a sort control only if its property is in `x-eolent-sortable` of the operation, and a filter control only if it is in `x-eolent-filterable` (both lists are generated into the client; the sortable one is new, see G1b); a column that is neither stays plain.
3. **Filter kinds per column**: text (a contains-search through `q` where the operation is `x-eolent-searchable`, otherwise an exact `filter[prop]`), a select (fixed options, `filter[prop]` with a list meaning "any of"), a date or number range (`[gte]` and `[lte]`).
4. **State is in the address.** Sort and column filters go through `useSearchState`, so a filtered or sorted list can be linked and reloaded, and "Clear filters" covers them. A change of sort or filter starts again from the first page (a new `deps` for `useList`).
5. **Rows keep the record rules** (AGENTS.md rule 9): the name cell is a `RecordLink`, the open row is `aria-selected`, and `/things` and `/things/:id` stay one component.
6. **Paging stays keyset.** The grid ends with `LoadMore`; with `includeTotal=true` it can show a row count. No page numbers and no jump to the page N, because the cursor is opaque.
7. **Texts come from the caller**, already localized (the kit has no strings of its own); the grid's own labels (sort, filter, clear, columns) are passed in or come from `shell.*` keys, English and Czech.
8. **Accessibility**: real table semantics (`aria-sort` on the sorted header, labelled filter controls, the filter row reachable by keyboard), no div grid.
9. **Virtualisation, column resizing, grouping, pinned columns and export are out of this plan.** Rows come in pages, so virtualisation is not needed; TanStack Virtual (MIT, ADR row first) is the answer if a screen keeps thousands of loaded rows on screen (with "Load more" the loaded set only grows, so a long session on a big list can get there).

## Steps

**G1a, `@eolent/ui` (decided here): the component.** `DataGrid` has no data knowledge and takes its state (sort, filters, rows) as props, so it belongs in `@eolent/ui`; the address and API mapping is in `@eolent/shell` (G1b). `DataGrid` with column description (`id`, `header`, `cell`, `sort`, `filter`), the header sort button, the filter row or popover, column visibility, the empty and loading states, `LoadMore`. ADR 0005 check: the TanStack Table row exists; the licence scan must pass with the new runtime dependency. Unit tests in jsdom (sort cycle, filter change, `aria-sort`, keyboard). README `## API` bullets (`tests/readme-coverage.test.ts`). A changeset.

**G1b, `@eolent/api-client` and `@eolent/shell`: the generated lists and the state.** Today the generator (`packages/api-client/scripts/generate.ts`) extracts only `x-eolent-filterable` into `filterable.ts` / `erp-filterable.ts`; there is no sortable counterpart, and the client has no typed `sort` option. This step extends the generator to emit a `SortableProperties` map next to `FilterableProperties` and types the `sort` option of the client from it. The same change is made where the generator is copied: the `eolent-web` template (`generate-api.mjs`) and its golden projects, in `packages/web` of this repository. Then a shell helper turns the grid's sort and filters into the `sort` and `filter` options and into the address, checked against the declared properties at compile time. Multi-column sort: the API's `sort` parameter takes one ordered list, so the grid keeps an ordered list of sorted columns (a plain click replaces it, a modifier click adds a column) and the helper writes it in the form `spec/api-conventions.md` section 5 defines; where an operation allows one sort property only, the grid offers single-column sort. Tests with the fake client.

_Built here (G1b, this repository):_ the generator writes `sortable.ts` / `erp-sortable.ts`, the client takes a typed `sort` option (an ordered list, sent as the comma-separated `sort` parameter and replacing `query.sort`), and `useGridQuery` in `@eolent/shell` keeps the sort and the filters in the address as `?sort=-name,createdAt&filter[status]=x` and gives them to the grid and to the call. The API's conventions know no "one sort property only" declaration, so the grid always offers multi-column sort. The web project template and its golden projects, now `packages/web` of this repository, write it too (`generate-api.mjs`).

**G1c, `@eolent/audit`: first screen.** Its filters are the richest (`occurredAt[gte]`, `actor.id`, `resource.type`), so it proves the design. The end-to-end test checks the address after a sort and a filter, and after a reload.

_Built here (G1c):_ the audit log list is a `DataGrid` on `useGridQuery` (sort by time, newest first by default; a filter per column; the address holds `sort` and `filter[...]`; the record and trace ids are columns that start hidden; `DataGrid` range filters gained `datetime` and columns `initiallyHidden`). The older `?outcome=denied` links no longer filter.

**G1d, the other lists, one pull request each:** identity (users, roles), tenants, then parties and invoicing (these two live in `apps/erp-sample` here until they move to their own repositories), then the catalog lists. Since the freeze of the add-on copies (2026-12-07) the parties and invoicing lists after the parties pull request are done in `eolent-parties-react` and `eolent-invoicing-react`.

_Built here (G1d, identity):_ the users list (state filter in its column, a sortable "Created" column, the search `q` stays in the toolbar) and the roles list (sort only, it declares no filter) are on `DataGrid` and `useGridQuery`. The older `?status=disabled` links no longer filter.

_Built here (G1d, tenants):_ the tenants list (state filter in its column, a sortable "Created" column, the search `q` stays in the toolbar) is on `DataGrid` and `useGridQuery`.

_Built here (G1d, parties):_ the companies, people and memberships lists are on `DataGrid`. Companies and people keep "nothing chosen is the active ones" (the empty option of the state filter reads "Active"). In memberships the company and the person are chosen from a list, so they stay in the toolbar; the relationship is a column filter. The relationship names list declares no sort or filter and stays as it is.

_Built in `eolent-invoicing-react` (G1d, invoicing):_ the invoices list is on `DataGrid` (the state and the seller are filters in their columns, a sortable "Created" column; the search and the range of issue dates stay in the toolbar, because the API names them `issuedFrom` and `issuedTo`, not as a column range). The sellers and catalog lists declare no sort or filter and stay plain tables.

**G1e, the generated screens (`packages/web`, golden files):** the generator writes `DataGrid` instead of the hand-written table, with the columns and the declared filterable and sortable properties of the entity. The golden files and the template, both in `packages/web`, change together.

_Built here (G1e):_ a generated list page is a `DataGrid`. It does not know when it is written what the backend declares (the .NET and Kotlin hosts declare differently), so the client generator also writes the two lists as values (`src/generated/lists.ts`) and `declaredColumns` of `@eolent/shell` keeps only the sorting and filtering that are declared. A fixed-value field and a lookup reference filter with a select, a text with a text box; a record picker reference has no filter. Sections under a record stay plain tables, because their sort and filters would share the page's address. `DataGrid` now renders every cell through one component type, so columns can be built on every render.

## Open points

- A list whose operation declares no sortable or filterable property gets the plain grid (a visual change only). Which columns are useful to filter depends on what each backend list declares; the screens that need more ask for it in the backend, not here.
- Bulk actions need backend support (listed in `ui-gaps.md`, which does not name row selection; selection itself is a client matter, but it has no use without a bulk action). The grid keeps a place for a selection column but builds none now.
