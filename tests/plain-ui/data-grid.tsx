// The plain kit's DataGrid, written without a table library: the grid holds no data, so the sort cycle, the filters and the columns menu are a few lines of state over the props.
import { useEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "./base.ts";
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
} from "./parts.tsx";
import type { DataGridLabels, DataGridProps, GridColumn, GridFilters, GridSort } from "./types.ts";

const noFilters: GridFilters = {};
const noSort: readonly GridSort[] = [];

const keysOf = (id: string): readonly string[] => [id, `${id}[gte]`, `${id}[lte]`];

/** The next sort after a click on a column: ascending, descending, none; with Shift the column is added to the sort instead of replacing it. */
function nextSort(sort: readonly GridSort[], id: string, add: boolean): readonly GridSort[] {
  const current = sort.find((entry) => entry.id === id);
  const next: GridSort | null =
    current === undefined ? { id, desc: false } : current.desc ? null : { id, desc: true };
  if (!add) {
    return next === null ? [] : [next];
  }
  if (current === undefined) {
    return [...sort, { id, desc: false }];
  }
  return next === null
    ? sort.filter((entry) => entry.id !== id)
    : sort.map((entry) => (entry.id === id ? next : entry));
}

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
  const [committed, setCommitted] = useState(value);
  if (value !== seen) {
    // Changed outside (cleared, a link): the box follows, and so does what counts as reported.
    setSeen(value);
    setDraft(value);
    setCommitted(value);
  }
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

function Filter<T extends object>({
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
    <div className="plain-range">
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
  // A column that starts hidden starts visible when its filter is already set (a linked address), so no filter applies without its control.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        columns
          .filter(
            (column) =>
              column.initiallyHidden === true &&
              column.hideable !== false &&
              keysOf(column.id).every((key) => (filters[key] ?? "") === ""),
          )
          .map((column) => column.id),
      ),
  );
  const visible = columns.filter((column) => !hidden.has(column.id));
  const shown = JSON.stringify(visible.map((column) => column.id));
  const report = useRef(onVisibleColumnsChange);
  useEffect(() => {
    report.current = onVisibleColumnsChange;
  });
  useEffect(() => {
    report.current?.(JSON.parse(shown) as readonly string[]);
  }, [shown]);
  const hideable = columns.filter((column) => column.hideable !== false);
  const setVisible = (id: string, on: boolean): void => {
    setHidden((previous) => {
      const next = new Set(previous);
      if (on) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    if (on) {
      return;
    }
    // A hidden column has no control left to undo its filter or its sort, so hiding it drops both.
    const cleared = Object.fromEntries(
      keysOf(id)
        .filter((key) => (filters[key] ?? "") !== "")
        .map((key) => [key, ""]),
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
    <div className={cn("plain-grid", className)}>
      {hideable.length > 1 ? (
        <details className="plain-columns-menu">
          <summary>{labels.columns}</summary>
          <ul className="plain-list">
            {hideable.map((column) => (
              <li key={column.id}>
                <label className="plain-choice">
                  <input
                    type="checkbox"
                    checked={!hidden.has(column.id)}
                    onChange={(event) => {
                      setVisible(column.id, event.target.checked);
                    }}
                  />
                  {column.header}
                </label>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <Table aria-busy={loading}>
        <TableHeader>
          <TableRow>
            {visible.map((column) => {
              const index = sort.findIndex((entry) => entry.id === column.id);
              const entry = sort[index];
              return (
                <TableHead
                  key={column.id}
                  scope="col"
                  numeric={column.numeric === true}
                  className={column.className}
                  aria-sort={
                    column.sortable !== true
                      ? undefined
                      : entry === undefined
                        ? "none"
                        : entry.desc
                          ? "descending"
                          : "ascending"
                  }
                >
                  {column.sortable === true ? (
                    <button
                      type="button"
                      className="plain-sort"
                      onClick={(event: MouseEvent) => {
                        onSortChange?.(nextSort(sort, column.id, event.shiftKey));
                      }}
                    >
                      {column.header}
                      <span aria-hidden="true">
                        {entry === undefined ? "" : entry.desc ? " ↓" : " ↑"}
                        {entry !== undefined && sort.length > 1 ? String(index + 1) : ""}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
          {visible.some((column) => column.filter !== undefined) ? (
            <TableRow>
              {visible.map((column) => (
                <TableHead key={column.id} scope="col">
                  <Filter
                    column={column}
                    filters={filters}
                    labels={labels}
                    delay={filterDelay}
                    onChange={change}
                  />
                </TableHead>
              ))}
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
            rows.map((row) => {
              const id = getRowId(row);
              return (
                <TableRow key={id} aria-selected={id === selectedId}>
                  {visible.map((column) => (
                    <TableCell key={column.id} numeric={column.numeric === true} className={column.className}>
                      {column.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
