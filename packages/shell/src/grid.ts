import { useCallback, useMemo } from "react";
import type { SortKey } from "@eolent/api-client";
import type { DataGridLabels, GridColumn, GridFilters, GridSort } from "@eolent/ui";
import { useT } from "./i18n.tsx";
import { useSearchState } from "./router.tsx";

/** A filter key of a grid: a filterable property, or one of its two range bounds (`occurredAt[gte]`, `occurredAt[lte]`); the keys the API's `filter` option takes. */
export type GridFilterKey<F extends string> = F | `${F}[gte]` | `${F}[lte]`;

/** What a list declares: the properties it can be sorted by and filtered by (`SortableProperties[path]` and `FilterableProperties[path]` of `@eolent/api-client`), and the order it shows when nothing is chosen. */
export interface GridQueryOptions<S extends string, F extends string> {
  readonly sortable: readonly S[];
  readonly filterable: readonly F[];
  /** The sort of the address when it names none, for a list whose backend default order is not the one to show (a sort at this value is left out of the address). */
  readonly defaultSort?: readonly SortKey<S>[];
}

/** The state of a grid kept in the address, in the forms `DataGrid` and the API's options take. */
export interface GridQuery<S extends string, F extends string> {
  /** For the `sort` prop of `DataGrid`. */
  readonly sort: readonly GridSort[];
  /** For the `filters` prop of `DataGrid`. */
  readonly filters: GridFilters;
  /** For `onSortChange` of `DataGrid`; a property that is not sortable is ignored. */
  readonly onSortChange: (sort: readonly GridSort[]) => void;
  /** For `onFiltersChange` of `DataGrid`; a property that is not filterable is ignored, and an empty value removes the filter. */
  readonly onFiltersChange: (patch: Readonly<Record<string, string>>) => void;
  /** For the `sort` option of a call of the client: `["-createdAt", "name"]`. */
  readonly apiSort: readonly SortKey<S>[];
  /** For the `filter` option of a call of the client. */
  readonly apiFilter: Readonly<Partial<Record<GridFilterKey<F>, string>>>;
  /** Changes with the sort and the filters: for the `deps` of `useList`, so that a new sort or filter starts again from the first page. */
  readonly key: string;
  /** True when any filter is set. */
  readonly filtered: boolean;
  /** Removes every filter and returns to the default sort. */
  readonly clear: () => void;
}

const bounds = ["[gte]", "[lte]"] as const;

// The address writes a filter as the API does: `filter[name]=x`, `filter[occurredAt][gte]=...`.
const addressKey = (key: string): string => {
  const bracket = key.indexOf("[");
  return bracket < 0 ? `filter[${key}]` : `filter[${key.slice(0, bracket)}]${key.slice(bracket)}`;
};

const sortText = (sort: readonly { readonly id: string; readonly desc: boolean }[]): string =>
  sort.map(({ id, desc }) => (desc ? `-${id}` : id)).join(",");

/**
 * The sort and the column filters of a grid, kept in the address with `useSearchState` (`?sort=-createdAt,name&filter[status]=active`), so that a sorted and filtered list can be linked and reloaded. It reads only the properties the
 * list declares: a name in the address that is not declared (a hand-edited link) is ignored, so the request never carries it. Name the declared lists as the types, `useGridQuery<SortableProperties["/api/v1/widgets"],
 * FilterableProperties["/api/v1/widgets"]>({ sortable: ["name"], filterable: ["name"] })`, and a property the description does not declare is a compile error, as is passing `apiSort` or `apiFilter` to another list's call.
 */
export function useGridQuery<const S extends string, const F extends string>(
  options: GridQueryOptions<S, F>,
): GridQuery<S, F> {
  const { sortable, filterable, defaultSort } = options;
  const keys = filterable.flatMap((property) => [property, ...bounds.map((bound) => `${property}${bound}`)]);
  const defaults: Record<string, string> = { sort: sortText(parse(defaultSort ?? [], sortable)) };
  for (const key of keys) {
    defaults[addressKey(key)] = "";
  }
  const [values, update] = useSearchState(defaults);

  const sortValue = values.sort ?? "";
  const filterValues = keys.map((key) => values[addressKey(key)] ?? "");
  const state = useMemo(() => {
    let sort = parse(sortValue.split(","), sortable);
    // An address that names no declared sort (a hand-edited link) shows the default order; an empty value is the user's choice of none.
    if (sort.length === 0 && sortValue !== "") {
      sort = parse(defaultSort ?? [], sortable);
    }
    const filters: Record<string, string> = {};
    keys.forEach((key, index) => {
      const value = filterValues[index] ?? "";
      if (value !== "") {
        filters[key] = value;
      }
    });
    const apiSort = sort.map(({ id, desc }) => (desc ? `-${id}` : id)) as SortKey<S>[];
    return { sort, filters, apiSort, key: JSON.stringify([apiSort, filters]) };
    // The lists are read through their values: a caller's inline literal is a new array on every render.
  }, [
    sortValue,
    (defaultSort ?? []).join(","),
    filterValues.join("\u0000"),
    sortable.join("\u0000"),
    filterable.join("\u0000"),
  ]);

  const onSortChange = useCallback(
    (sort: readonly GridSort[]) => {
      update({ sort: sortText(sort.filter(({ id }) => (sortable as readonly string[]).includes(id))) });
    },
    [update, sortable.join("\u0000")],
  );
  const onFiltersChange = useCallback(
    (patch: Readonly<Record<string, string>>) => {
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(patch)) {
        if (keys.includes(key)) {
          next[addressKey(key)] = value;
        }
      }
      update(next);
    },
    [update, filterable.join("\u0000")],
  );
  const clear = useCallback(() => {
    update({ ...Object.fromEntries(keys.map((key) => [addressKey(key), ""])), sort: defaults.sort ?? "" });
  }, [update, filterable.join("\u0000"), defaults.sort]);

  return {
    sort: state.sort,
    filters: state.filters,
    onSortChange,
    onFiltersChange,
    apiSort: state.apiSort,
    apiFilter: state.filters as Partial<Record<GridFilterKey<F>, string>>,
    key: state.key,
    filtered: Object.keys(state.filters).length > 0,
    clear,
  };
}

// The sort keys that name a declared property, once each and in order; a leading `-` is descending.
function parse(tokens: readonly string[], sortable: readonly string[]): GridSort[] {
  const result: GridSort[] = [];
  for (const token of tokens) {
    const desc = token.startsWith("-");
    const id = desc ? token.slice(1) : token;
    if (sortable.includes(id) && !result.some((entry) => entry.id === id)) {
      result.push({ id, desc });
    }
  }
  return result;
}

/**
 * The columns of a grid cut to what the list declares, for a screen that does not know it when it is written (a generated screen reads it from the application's generated client): a column sorts when its `id` is a sortable property and keeps
 * its filter only when it is a filterable one, so the grid never offers what the backend would refuse.
 */
export function declaredColumns<T extends object>(
  declared: { readonly sortable: readonly string[]; readonly filterable: readonly string[] },
  columns: readonly GridColumn<T>[],
): readonly GridColumn<T>[] {
  return columns.map(({ filter, ...column }) => ({
    ...column,
    sortable: declared.sortable.includes(column.id),
    ...(filter === undefined || !declared.filterable.includes(column.id) ? {} : { filter }),
  }));
}

/** The labels of a `DataGrid` from the shell's `shell.grid.*` texts. */
export function useGridLabels(): DataGridLabels {
  const t = useT();
  return useMemo(
    () => ({
      filterBy: (header: string) => t("shell.grid.filterBy", { header }),
      from: (header: string) => t("shell.grid.from", { header }),
      to: (header: string) => t("shell.grid.to", { header }),
      any: t("shell.grid.any"),
      columns: t("shell.grid.columns"),
      loading: t("shell.loading"),
    }),
    [t],
  );
}
