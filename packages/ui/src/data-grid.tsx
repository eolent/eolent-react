import {
  columnVisibilityFeature,
  flexRender,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import {
  Input,
  Select,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./components.tsx";
import { cn } from "./cn.ts";

/**
 * A grid for a list that the server pages, sorts and filters (`DataGrid`). It holds no data and no address: the caller passes the rows, the sort and the filter values, and gets changes back, so the list is
 * loaded and linked the way the screen decides. TanStack Table (ADR 0005) runs the column model, the sort cycle and the column visibility behind this interface; none of its types is exported.
 */

/** What a custom filter control is given: the value of the filter (empty for none), its name for assistive technology and how to say a new value (empty takes the filter away). */
export interface GridFilterControl {
  readonly value: string;
  readonly label: string;
  readonly onChange: (value: string) => void;
}

/** What a column's filter control is: text (a search), a choice of fixed values, a range of dates (`datetime` also takes the time of day, to the minute) or numbers, or a control of the caller's own (a picker of a record). */
export type GridFilter =
  | { readonly kind: "text" }
  | {
      readonly kind: "select";
      readonly options: readonly { readonly value: string; readonly label: string }[];
      /** The text of the empty first option of this filter, already localized; without it the grid's `labels.any` is used. For a column the grid-wide text does not fit ("Any state" over a yes/no column). */
      readonly anyLabel?: string;
    }
  | { readonly kind: "range"; readonly type: "date" | "datetime" | "number" }
  | { readonly kind: "custom"; readonly render: (control: GridFilterControl) => ReactNode };

/**
 * A value of a column for a program instead of a person: what a list writes into a file. `date` is a calendar date (`2026-12-16`) and `dateTime` a moment (`2026-12-16T09:30:00Z`), as the API writes them.
 */
export type GridValue =
  string | number | boolean | null | undefined | { readonly date: string } | { readonly dateTime: string };

/** One column. `id` is the property the API names (`createdAt`, `actor.id`): it keys the sort and the filter. A column offers a sort control only with `sortable` and a filter control only with `filter`: the caller sets them from what the operation declares. */
export interface GridColumn<T extends object> {
  readonly id: string;
  /** The header text, already localized. */
  readonly header: string;
  readonly cell: (row: T) => ReactNode;
  /** The value of the cell for an export of the list, when it is not the property named by `id` or the plain text of `cell` (a badge, a linked record). The grid itself never reads it. */
  readonly value?: (row: T) => GridValue;
  readonly sortable?: boolean;
  readonly filter?: GridFilter;
  /** A column the user may switch off in the columns menu (default true); the one that names the record should be `false`. */
  readonly hideable?: boolean;
  /** Starts hidden (the columns menu shows it), for a column that is useful to filter by but would crowd the table. A column whose filter is set when the grid first renders (a linked address) starts visible, so no filter is applied without its control. */
  readonly initiallyHidden?: boolean;
  /** A column of numbers: its header and cells are aligned to the end. */
  readonly numeric?: boolean;
  readonly className?: string;
}

/** A sorted column; the list is in priority order (the first is the main sort). */
export interface GridSort {
  readonly id: string;
  readonly desc: boolean;
}

/** The filter values by key, a missing or empty key meaning no filter: `id` for a text or select column, `id[gte]` and `id[lte]` for the two bounds of a range, the names the API filters by. */
export type GridFilters = Readonly<Record<string, string>>;

/** The texts of the grid, already localized: the kit holds none. */
export interface DataGridLabels {
  readonly filterBy: (header: string) => string;
  readonly from: (header: string) => string;
  readonly to: (header: string) => string;
  /** The first, empty option of a select filter ("Any"). */
  readonly any: string;
  /** The columns menu. */
  readonly columns: string;
  readonly loading: string;
}

export interface DataGridProps<T extends object> {
  /** Must be stable (declared once or memoized): a new array every render rebuilds the column model. */
  readonly columns: readonly GridColumn<T>[];
  /** Must be stable too (state of the list, not a fresh `?? []` every render). */
  readonly rows: readonly T[];
  readonly getRowId: (row: T) => string;
  readonly labels: DataGridLabels;
  readonly sort?: readonly GridSort[];
  /** Called with the new sort list: a plain click on a header replaces it, a click with Shift adds the column; a third click removes it. */
  readonly onSortChange?: (sort: readonly GridSort[]) => void;
  readonly filters?: GridFilters;
  /** Called with the changed keys only (an empty string removes a filter). */
  readonly onFiltersChange?: (patch: Readonly<Record<string, string>>) => void;
  /** The id of the open record: its row is `aria-selected`. */
  readonly selectedId?: string | undefined;
  readonly loading?: boolean;
  /** What a list shows when it has no rows (an `EmptyState`). */
  readonly empty?: ReactNode;
  /** The delay of a text filter after the last key, in milliseconds (default 300). */
  readonly filterDelay?: number;
  readonly className?: string;
  /** Called with the ids of the columns shown, in order: once when the grid appears and after every change in the columns menu. Optional for an implementation: a list whose grid does not call it exports every column. */
  readonly onVisibleColumnsChange?: (ids: readonly string[]) => void;
}

const features = tableFeatures({ columnVisibilityFeature, rowSortingFeature });

const noFilters: GridFilters = {};
const noSort: readonly GridSort[] = [];

function TextFilter({
  value,
  label,
  delay,
  onCommit,
}: {
  readonly value: string;
  readonly label: string;
  readonly delay: number;
  readonly onCommit: (value: string) => void;
}): ReactNode {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  // The text last reported to the caller, so a caller that does not pass the filters back gets one call per burst.
  const [committed, setCommitted] = useState(value);
  if (value !== seen) {
    // The filter changed outside (cleared, a link): the box follows it, and so does what counts as reported.
    setSeen(value);
    setDraft(value);
    setCommitted(value);
  }
  // The caller's callback is a new function on every render: kept in a ref, so a render of the grid does not restart the delay.
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  });
  useEffect(() => {
    if (draft === committed) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setCommitted(draft);
      commit.current(draft);
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [draft, committed, delay]);
  return (
    <Input
      type="search"
      aria-label={label}
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
    />
  );
}

function FilterCell<T extends object>({
  column,
  filters,
  labels,
  delay,
  onChange,
}: {
  readonly column: GridColumn<T>;
  readonly filters: GridFilters;
  readonly labels: DataGridLabels;
  readonly delay: number;
  readonly onChange: (patch: Readonly<Record<string, string>>) => void;
}): ReactNode {
  const { filter, id, header } = column;
  if (filter === undefined) {
    return null;
  }
  if (filter.kind === "text") {
    return (
      <TextFilter
        value={filters[id] ?? ""}
        label={labels.filterBy(header)}
        delay={delay}
        onCommit={(value) => {
          onChange({ [id]: value });
        }}
      />
    );
  }
  if (filter.kind === "select") {
    return (
      <Select
        aria-label={labels.filterBy(header)}
        value={filters[id] ?? ""}
        onChange={(event) => {
          onChange({ [id]: event.target.value });
        }}
      >
        <option value="">{filter.anyLabel ?? labels.any}</option>
        {filter.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    );
  }
  if (filter.kind === "custom") {
    return filter.render({
      value: filters[id] ?? "",
      label: labels.filterBy(header),
      onChange: (value) => {
        onChange({ [id]: value });
      },
    });
  }
  return (
    // A date and time takes the width of its own: the two bounds stack, so a column of them does not push the others out of the table.
    <div className={cn("flex gap-1", filter.type === "datetime" && "flex-col")}>
      {(["gte", "lte"] as const).map((bound) => {
        const key = `${id}[${bound}]`;
        return (
          <Input
            key={bound}
            type={filter.type === "datetime" ? "datetime-local" : filter.type}
            aria-label={bound === "gte" ? labels.from(header) : labels.to(header)}
            value={filters[key] ?? ""}
            onChange={(event) => {
              onChange({ [key]: event.target.value });
            }}
          />
        );
      })}
    </div>
  );
}

// One component type for every cell: a screen that builds its columns anew on a render does not remount what is in a cell, and a cell that uses a hook keeps it to itself.
function CellContent<T>({
  render,
  row,
}: {
  readonly render: ((row: T) => ReactNode) | undefined;
  readonly row: T;
}): ReactNode {
  return render?.(row);
}

/**
 * A table with sort buttons in the headers, a filter row and a columns menu, for a list that the server sorts and filters. Sorting and filtering are not done here: the grid reports what the user asked for and shows the rows it is given, so the
 * caller starts the list again from the first page. A header is a real `<th>` with `aria-sort`, the sort control is a button in it, and every filter control has a label.
 */
export function DataGrid<T extends object>({
  columns,
  rows,
  getRowId,
  labels,
  sort = noSort,
  onSortChange,
  filters = noFilters,
  onFiltersChange,
  selectedId,
  loading = false,
  empty,
  filterDelay = 300,
  className,
  onVisibleColumnsChange,
}: DataGridProps<T>): ReactNode {
  const [visibility, setVisibility] = useState<Readonly<Record<string, boolean>>>(() =>
    Object.fromEntries(
      columns
        .filter(
          (column) =>
            column.initiallyHidden === true &&
            column.hideable !== false &&
            [column.id, `${column.id}[gte]`, `${column.id}[lte]`].every((key) => (filters[key] ?? "") === ""),
        )
        .map((column) => [column.id, false]),
    ),
  );
  const definitions = useMemo<ColumnDef<typeof features, T>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        // The server sorts, so the value is never read; a column needs an accessor to be sortable at all.
        accessorFn: () => null,
        header: column.header,
        enableSorting: column.sortable === true,
        enableHiding: column.hideable !== false,
      })),
    [columns],
  );
  const table = useTable({
    features,
    columns: definitions,
    data: rows,
    getRowId,
    manualSorting: true,
    // The sort cycle is the same for every column: ascending, descending, none.
    sortDescFirst: false,
    state: { sorting: [...sort], columnVisibility: { ...visibility } },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater([...sort]) : updater;
      onSortChange?.(next.map(({ id, desc }) => ({ id, desc })));
    },
    onColumnVisibilityChange: (updater) => {
      setVisibility((previous) => {
        const next = typeof updater === "function" ? updater({ ...previous }) : updater;
        return { ...next };
      });
    },
  });
  const byId = new Map(columns.map((column) => [column.id, column] as const));
  const visible = table.getVisibleLeafColumns();
  const shown = JSON.stringify(visible.map((column) => column.id));
  const report = useRef(onVisibleColumnsChange);
  useEffect(() => {
    report.current = onVisibleColumnsChange;
  });
  useEffect(() => {
    report.current?.(JSON.parse(shown) as readonly string[]);
  }, [shown]);
  const filterable = visible.some((column) => byId.get(column.id)?.filter !== undefined);
  const hideable = table.getAllLeafColumns().filter((column) => column.getCanHide());
  // A column that is hidden has no control left to undo its filter or its sort, so hiding it drops both: what the list shows must be what the visible controls say.
  const hide = (id: string): void => {
    const cleared = Object.fromEntries(
      [id, `${id}[gte]`, `${id}[lte]`].filter((key) => (filters[key] ?? "") !== "").map((key) => [key, ""]),
    );
    if (Object.keys(cleared).length > 0) {
      onFiltersChange?.(cleared);
    }
    if (sort.some((entry) => entry.id === id)) {
      onSortChange?.(sort.filter((entry) => entry.id !== id));
    }
  };
  const change = (patch: Readonly<Record<string, string>>): void => {
    onFiltersChange?.(patch);
  };
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {hideable.length > 1 ? (
        <details className="relative self-end">
          <summary className="cursor-pointer select-none rounded-md border border-input px-3 py-1.5 text-sm">
            {labels.columns}
          </summary>
          <ul className="absolute right-0 z-10 mt-1 flex min-w-40 flex-col gap-1 rounded-md border border-border bg-background p-2 shadow-md">
            {hideable.map((column) => (
              <li key={column.id}>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={column.getIsVisible()}
                    onChange={(event) => {
                      column.toggleVisibility(event.target.checked);
                      if (!event.target.checked) {
                        hide(column.id);
                      }
                    }}
                  />
                  {byId.get(column.id)?.header}
                </label>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <Table aria-busy={loading}>
        <TableHeader>
          <TableRow>
            {table.getHeaderGroups().flatMap((group) =>
              group.headers.map((header) => {
                const column = header.column;
                const direction = column.getIsSorted();
                const label = flexRender(column.columnDef.header, header.getContext());
                return (
                  <TableHead
                    key={header.id}
                    scope="col"
                    numeric={byId.get(column.id)?.numeric === true}
                    className={byId.get(column.id)?.className}
                    aria-sort={
                      !column.getCanSort()
                        ? undefined
                        : direction === "asc"
                          ? "ascending"
                          : direction === "desc"
                            ? "descending"
                            : "none"
                    }
                  >
                    {column.getCanSort() ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-sm font-medium hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={(event: MouseEvent) => {
                          column.getToggleSortingHandler()?.(event);
                        }}
                      >
                        {label}
                        <span aria-hidden="true">
                          {direction === "asc" ? "▲" : direction === "desc" ? "▼" : ""}
                          {direction !== false && sort.length > 1 ? column.getSortIndex() + 1 : ""}
                        </span>
                      </button>
                    ) : (
                      label
                    )}
                  </TableHead>
                );
              }),
            )}
          </TableRow>
          {filterable ? (
            <TableRow>
              {visible.map((column) => {
                const definition = byId.get(column.id);
                return (
                  <TableHead key={column.id} scope="col" className="py-1 font-normal">
                    {definition === undefined ? null : (
                      <FilterCell
                        column={definition}
                        filters={filters}
                        labels={labels}
                        delay={filterDelay}
                        onChange={change}
                      />
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ) : null}
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={visible.length}>
                {loading ? <Spinner label={labels.loading} /> : empty}
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} aria-selected={row.id === selectedId}>
                {row.getAllCells().map((cell) =>
                  cell.column.getIsVisible() ? (
                    <TableCell
                      key={cell.id}
                      numeric={byId.get(cell.column.id)?.numeric === true}
                      className={byId.get(cell.column.id)?.className}
                    >
                      <CellContent render={byId.get(cell.column.id)?.cell} row={cell.row.original} />
                    </TableCell>
                  ) : null,
                )}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
