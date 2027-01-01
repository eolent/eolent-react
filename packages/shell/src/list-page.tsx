import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { SortKey } from "@eolent/api-client";
import { Button, DataGrid, EmptyState, Input, LoadMore, Page, Stack, Text, Toolbar } from "@eolent/ui";
import type { DataGridLabels, GridColumn } from "@eolent/ui";
import { useList } from "./data.tsx";
import { useBulk } from "./list-bulk.tsx";
import type { BulkDescription } from "./list-bulk.tsx";
import type { Page as ListPageOfItems } from "./data.tsx";
import { useGridLabels, useGridQuery } from "./grid.ts";
import type { GridFilterKey, GridQuery } from "./grid.ts";
import { useT } from "./i18n.tsx";
import { defaultExportLimit, useListExport } from "./list-export.tsx";
import { ListImport } from "./list-import.tsx";
import { OpenedRecord } from "./opened-record.tsx";
import type { ImportDescription } from "./import-types.ts";
import type { NamesReader } from "./names.ts";
import { ProblemAlert } from "./problem.tsx";
import { useSelectedRecord } from "./router.tsx";

/** What `load` of a list page is given: the sort, the filters and the search in the forms the client's options take, and the cursor of the next page (none for the first). */
export interface ListQuery<S extends string, F extends string> {
  readonly sort: readonly SortKey<S>[];
  readonly filter: Readonly<Partial<Record<GridFilterKey<F>, string>>>;
  /** The search, trimmed; absent when the box is empty or the list is not `searchable`. */
  readonly q?: string;
  readonly cursor?: string;
  /** Set by an export: how many rows to ask for instead of the page's own number. `pageParameters` passes it on. */
  readonly limit?: number;
  /** Set by an export: ask for `totalCount` too. `pageParameters` passes it on. */
  readonly includeTotal?: true;
}

/**
 * The paging parameters of a list call, for its `query` option: `limit` (the page's own number of rows, or more when an export asks), `cursor` and `includeTotal`. A `load` that writes `limit` and `cursor` by hand works too, but an
 * export of it goes by the page's own number of rows and cannot say how many there are.
 */
export function pageParameters(
  query: Pick<ListQuery<string, string>, "cursor" | "limit" | "includeTotal">,
  pageSize: number,
): { readonly limit: number; readonly cursor?: string; readonly includeTotal?: true } {
  return {
    limit: query.limit ?? pageSize,
    ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
    ...(query.includeTotal === undefined ? {} : { includeTotal: query.includeTotal }),
  };
}

/** What the open record and the dialogs of a list page get, to change the list after an action: load it again, open or close a record. */
export interface ListPageControls {
  readonly reload: () => void;
  readonly setSelected: (id: string | undefined) => void;
}

/** What a screen gives a list page (decision 3 of the list page plan). */
export interface ListPageOptions<T extends object, S extends string, F extends string> {
  /** The page's title, the one `h1` of the page. */
  readonly title: string;
  /** A sentence under the title that says what the list is, when it needs one. */
  readonly description?: ReactNode;
  /** The properties the list's operation declares as sortable (`SortableProperties[path]`). */
  readonly sortable: readonly S[];
  /** The properties the list's operation declares as filterable (`FilterableProperties[path]`); a column filters only on one of these. */
  readonly filterable: readonly F[];
  readonly defaultSort?: readonly SortKey<S>[];
  /** True when another application writes the same data (an imported entity): the page says that its changes are not shown until the list is loaded again. */
  readonly externalChanges?: boolean;
  /** True when the operation takes a search `q`: the page then shows a search box, kept in the address. */
  readonly searchable?: boolean;
  /** Loads one page: call the client with the query's `sort`, `filter` and `q`, and with `pageParameters(query, 25)`. A new sort, filter or search starts again from the first page. */
  readonly load: (query: ListQuery<S, F>, signal: AbortSignal) => Promise<ListPageOfItems<T>>;
  /** What else the list depends on (the client, a scope): a change starts again from the first page. Keep the same length on every render, as the deps of a hook. */
  readonly deps?: readonly unknown[];
  /** The columns; a function of `open` when a cell opens the record (the `onSelect` of a `RecordLink`). Keep its identity stable (`useCallback`, `useMemo`), it is read once per identity. */
  readonly columns: readonly GridColumn<T>[] | ((open: (id: string) => void) => readonly GridColumn<T>[]);
  readonly getRowId: (row: T) => string;
  /** The list's address (`/audit-logs`): the open record is `<base>/<id>` (`useSelectedRecord`). */
  readonly base: string;
  /** The empty texts: `none` when the list has nothing yet, `noMatch` (default: the shell's) when the filters or the search match nothing; `action` (a create button) beside `none` only. */
  readonly empty: { readonly none: string; readonly noMatch?: string; readonly action?: ReactNode };
  /** The label of the search box (default: the shell's _Search_). */
  readonly searchLabel?: string;
  /** Labels of the grid that the screen words its own way (a select filter's "Any state"); the others are the shell's. */
  readonly gridLabels?: Partial<DataGridLabels>;
  /**
   * The page's actions, beside the title. Their outcome goes to a toast (`useChange`, `failure: "toast"`), never into the page. A function is given the page's controls, as `detail` and `dialogs` are,
   * so an action can load the list again after it changed it (a `CollectionAction` with `onDone={controls.reload}`); a node as before keeps working.
   */
  readonly actions?: ReactNode | ((controls: ListPageControls) => ReactNode);
  /**
   * _Import from Excel_ (hub spec/import.md): the template, the check that writes nothing and the create, shown to a person who holds every one of its permissions.
   * The list loads again after an import. It needs an `AccessProvider`.
   */
  readonly importRows?: ImportDescription;
  /**
   * Several records at once (hub spec/many-rows.md): rows are chosen, and then deleted, changed or (in the _Deleted_ view) restored after a question, all of them or none; a refusal names every wrong record.
   * A person without the permissions sees nothing of it. It needs an `AccessProvider`; `useBulkAccess` reads the permissions.
   */
  readonly bulk?: BulkDescription<T> | undefined;
  /** `false` takes _Export to Excel_ away. It is a matter of layout, not of protection: who may read the list can read all of it. */
  readonly exportable?: boolean;
  /** How many rows an export holds at most (default 10,000); for a longer list the page asks before it exports the first ones. */
  readonly exportLimit?: number;
  /**
   * For each column whose property is the id of another record, by the column's id: how the export reads the names, so that the file has the name and not the id. It comes before the column's `value`. Leave a column out, or give
   * `undefined`, when the person may not read those records.
   */
  readonly exportNames?: Readonly<Record<string, NamesReader | undefined>>;
  /** The labels of what the records have and the list does not carry, so the file lacks it (a long text): the export says so. */
  readonly exportLeftOut?: readonly string[] | undefined;
  /** Filters that are not a column (a date range the API names `issuedFrom`/`issuedTo`), in the toolbar after the search box. */
  readonly toolbar?: ReactNode;
  /** The open record, under the list: given its id, a function that closes it, and the page's controls. It is mounted afresh for each id. */
  readonly detail?: (id: string, close: () => void, controls: ListPageControls) => ReactNode;
  /** The page's dialogs (a create form), always mounted after the open record; given the page's controls, to open what they made and load the list again. */
  readonly dialogs?: (controls: ListPageControls) => ReactNode;
}

/** What `useListPage` gives back: the page, and what a screen needs to wire its actions. */
export interface ListPageState<S extends string, F extends string, T = unknown> {
  readonly element: ReactNode;
  /** The rows loaded so far, for what a screen derives from them (the names of records the rows point to). */
  readonly items: readonly T[];
  /** Loads the list again from the first page (after a page action changed it). */
  readonly reload: () => void;
  readonly selected: string | undefined;
  readonly setSelected: (id: string | undefined) => void;
  /** The sort, filters and search of the address, for a screen that shows them elsewhere too. */
  readonly grid: GridQuery<S, F>;
}

// The delay of the search box after the last key, the same as the grid's text filters.
const searchDelay = 300;

/** The search box: typing waits for a pause before the address (and so the list) changes; a change of the address from elsewhere (_Clear filters_, Back) is shown at once. */
function SearchBox(props: {
  readonly value: string;
  readonly label: string;
  readonly onCommit: (value: string) => void;
}): ReactNode {
  const { value, label, onCommit } = props;
  const [draft, setDraft] = useState(value);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  const shown = useRef(value);
  useEffect(() => {
    if (value !== shown.current) {
      shown.current = value;
      setDraft(value);
    }
  }, [value]);
  useEffect(() => {
    if (draft === shown.current) {
      return undefined;
    }
    const timer = setTimeout(() => {
      shown.current = draft;
      commit.current(draft);
    }, searchDelay);
    return () => {
      clearTimeout(timer);
    };
  }, [draft]);
  return (
    <Input
      aria-label={label}
      placeholder={label}
      maxWidth="lg"
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
    />
  );
}

/**
 * A list page in one fixed layout (decision 2 of the list page plan): the title with the page's actions beside it; a toolbar with the search box, the screen's own filters and _Clear filters_ while a filter is set; the problem
 * of the list with _Try again_; the grid with its column control and the column filters; _Load more_; and the open record under it. The sort, the filters, the search and the open record are in the address. A screen chooses
 * what is in each place, never where the places are.
 */
export function useListPage<T extends object, const S extends string, const F extends string>(
  options: ListPageOptions<T, S, F>,
): ListPageState<S, F, T> {
  const t = useT();
  const shellLabels = useGridLabels();
  const { gridLabels } = options;
  const labels = useMemo(() => ({ ...shellLabels, ...gridLabels }), [shellLabels, gridLabels]);
  const grid = useGridQuery<S, F>({
    sortable: options.sortable,
    filterable: options.filterable,
    searchable: options.searchable === true,
    ...(options.defaultSort === undefined ? {} : { defaultSort: options.defaultSort }),
  });
  const [selected, setSelected] = useSelectedRecord(options.base);
  // Pressing the name of the record that is already open shows it again.
  const [reveal, setReveal] = useState(0);
  // The columns and the screen's load are read through refs: a caller's inline function is new on every render, and the list must reload only when the query or `deps` change.
  const select = useRef(setSelected);
  select.current = (id) => {
    if (id !== undefined && id === selected) {
      setReveal((count) => count + 1);
    }
    setSelected(id);
  };
  const latest = useRef({ load: options.load, grid });
  latest.current = { load: options.load, grid };
  const list = useList(
    (cursor, signal) => {
      const { load, grid: current } = latest.current;
      return load(
        {
          sort: current.apiSort,
          filter: current.apiFilter,
          ...current.apiQuery,
          ...(cursor === undefined ? {} : { cursor }),
        },
        signal,
      );
    },
    [grid.key, ...(options.deps ?? [])],
  );
  // True from the first answer of the list on: before it, the rows would still push an open record further down.
  const listed = useRef(false);
  listed.current ||= !list.loading;
  const { columns: given } = options;
  const columns = useMemo(
    () =>
      typeof given === "function"
        ? given((id) => {
            select.current(id);
          })
        : given,
    [given],
  );
  const bulk = useBulk(
    options.bulk,
    list.items,
    options.getRowId,
    `${grid.key} ${options.bulk?.deleted === true ? "deleted" : ""}`,
    list.reload,
  );
  const gridColumns = useMemo(
    () => (bulk.column === undefined ? columns : [bulk.column, ...columns]),
    [bulk.column, columns],
  );
  const [visible, setVisible] = useState<readonly string[] | undefined>(undefined);
  const exported = useListExport<T>({
    title: options.title,
    columns: visible === undefined ? columns : columns.filter((column) => visible.includes(column.id)),
    limit: options.exportLimit ?? defaultExportLimit,
    names: options.exportNames,
    leftOut: options.exportLeftOut,
    empty: list.items.length === 0,
    loader: () => {
      const { load, grid: current } = latest.current;
      const query = { sort: current.apiSort, filter: current.apiFilter, ...current.apiQuery };
      return (page, signal) => load({ ...query, ...page }, signal);
    },
  });
  const exportable = options.exportable !== false;
  // Clear filters also drops a search typed but not yet sent: the box is mounted afresh, so its pending text and its timer go with it.
  const [clears, setClears] = useState(0);
  const { clear: clearGrid } = grid;
  const clear = useCallback(() => {
    setClears((count) => count + 1);
    clearGrid();
  }, [clearGrid]);
  const close = (): void => {
    setSelected(undefined);
  };
  // One object while reload and setSelected stay the same, so a dialog or a detail that depends on it is not redone.
  const { reload } = list;
  const controls = useMemo<ListPageControls>(() => ({ reload, setSelected }), [reload, setSelected]);
  const own = typeof options.actions === "function" ? options.actions(controls) : options.actions;
  const actions =
    options.importRows === undefined ? (
      own
    ) : (
      <>
        <ListImport title={options.title} description={options.importRows} onImported={reload} />
        {own}
      </>
    );
  const toolbar =
    options.searchable === true || options.toolbar !== undefined || grid.filtered ? (
      <Toolbar>
        {options.searchable === true ? (
          <SearchBox
            key={clears}
            value={grid.search}
            label={options.searchLabel ?? t("shell.list.search")}
            onCommit={grid.onSearchChange}
          />
        ) : null}
        {options.toolbar}
        {grid.filtered ? (
          <Button variant="ghost" onClick={clear}>
            {t("shell.grid.clear")}
          </Button>
        ) : null}
      </Toolbar>
    ) : null;
  const element = (
    <Page
      title={options.title}
      actions={
        exportable || options.importRows !== undefined ? (
          <Stack direction="horizontal" gap="sm" align="center" wrap>
            {exportable ? exported.actions : null}
            {actions}
          </Stack>
        ) : (
          actions
        )
      }
      detail={
        <>
          {selected === undefined || options.detail === undefined ? null : (
            <OpenedRecord key={selected} ready={listed.current} reveal={reveal}>
              {options.detail(selected, close, controls)}
            </OpenedRecord>
          )}
          {options.dialogs?.(controls)}
          {exportable ? exported.dialog : null}
          {bulk.dialogs}
        </>
      }
    >
      {options.description === undefined ? null : (
        <Text size="base" tone="muted">
          {options.description}
        </Text>
      )}
      {options.externalChanges === true ? (
        <Text size="base" tone="muted">
          {t("shell.list.externalChanges")}
        </Text>
      ) : null}
      {toolbar}
      {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
      {exported.problem === undefined ? null : <ProblemAlert problem={exported.problem} />}
      {bulk.bar}
      <DataGrid
        columns={gridColumns}
        onVisibleColumnsChange={setVisible}
        rows={list.items}
        getRowId={options.getRowId}
        labels={labels}
        sort={grid.sort}
        onSortChange={grid.onSortChange}
        filters={grid.filters}
        onFiltersChange={grid.onFiltersChange}
        selectedId={selected}
        loading={list.loading}
        empty={
          list.problem === undefined ? (
            <EmptyState
              {...(grid.filtered || options.empty.action === undefined
                ? {}
                : { action: options.empty.action })}
            >
              {grid.filtered ? (options.empty.noMatch ?? t("shell.grid.noMatch")) : options.empty.none}
            </EmptyState>
          ) : undefined
        }
      />
      <LoadMore
        hasMore={list.hasMore}
        loading={list.loading}
        onMore={list.more}
        label={t("shell.list.more")}
        loadingLabel={t("shell.loading")}
      />
    </Page>
  );
  return { element, items: list.items, reload: list.reload, selected, setSelected, grid };
}

/** A list page for a screen that needs nothing back from it; see {@link useListPage}. */
export function ListPage<T extends object, const S extends string, const F extends string>(
  props: ListPageOptions<T, S, F>,
): ReactNode {
  return useListPage(props).element;
}
