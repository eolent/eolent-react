// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createClient } from "@eolent/api-client";
import type { FilterableProperties, SortableProperties } from "@eolent/api-client";
import { createAccess, createModuleRegistry } from "@eolent/core";
import type { ComponentType } from "react";
import { I18nProvider } from "./i18n.tsx";
import { useGridQuery } from "./grid.ts";
import { Shell } from "./shell.tsx";
import { createTranslator, shellMessages } from "./translator.ts";

afterEach(cleanup);

type Logs = "/api/v1/audit-logs";

function Grid(): React.ReactNode {
  const grid = useGridQuery<SortableProperties[Logs], FilterableProperties[Logs]>({
    sortable: ["occurredAt"],
    filterable: ["occurredAt", "kind", "actor.id"],
    defaultSort: ["-occurredAt"],
  });
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          grid.onSortChange([{ id: "occurredAt", desc: false }]);
        }}
      >
        oldest
      </button>
      <button
        type="button"
        onClick={() => {
          grid.onSortChange([]);
        }}
      >
        unsorted
      </button>
      <button
        type="button"
        onClick={() => {
          grid.onFiltersChange({ kind: "create", "occurredAt[gte]": "2026-11-01", nonsense: "x" });
        }}
      >
        filter
      </button>
      <button type="button" onClick={grid.clear}>
        clear
      </button>
      <p>
        {grid.apiSort.join("|")} {JSON.stringify(grid.apiFilter)} {String(grid.filtered)}
      </p>
    </div>
  );
}

function shellAt(search: string, onNavigate: (...args: unknown[]) => void) {
  const registry = createModuleRegistry<ComponentType>();
  registry.register({ name: "Grid", routes: [{ id: "grid.list", path: "/grid", component: Grid }] });
  const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
  const access = createAccess({ tenantId: "t", permissions: [], features: {} });
  const element = (q: string) => (
    <I18nProvider translator={translator}>
      <Shell
        registry={registry}
        access={access}
        path="/grid"
        search={q}
        onNavigate={onNavigate}
        title="Eolent"
      />
    </I18nProvider>
  );
  const view = render(element(search));
  return {
    at: (q: string) => {
      view.rerender(element(q));
    },
  };
}

describe("useGridQuery", () => {
  it("starts from the default sort, and answers in the forms of the grid and of the client", () => {
    shellAt("", () => undefined);
    expect(screen.getByText("-occurredAt {} false")).toBeTruthy();
  });

  it("writes the sort and the filters as the API names them, leaves the default out and ignores what is not declared", () => {
    const moves: unknown[][] = [];
    const view = shellAt("", (...args) => moves.push(args));

    fireEvent.click(screen.getByRole("button", { name: "oldest" }));
    expect(moves[0]).toEqual(["/grid?sort=occurredAt", { replace: true }]);

    fireEvent.click(screen.getByRole("button", { name: "unsorted" }));
    expect(moves[1]).toEqual(["/grid?sort=", { replace: true }]);

    // The address is not fed back in this test, so the move before still counts (the empty sort stays).
    fireEvent.click(screen.getByRole("button", { name: "filter" }));
    expect(moves[2]).toEqual([
      "/grid?sort=&filter%5Bkind%5D=create&filter%5BoccurredAt%5D%5Bgte%5D=2026-11-01",
      { replace: true },
    ]);

    view.at("?sort=occurredAt&filter[kind]=create&filter[occurredAt][gte]=2026-11-01");
    expect(screen.getByText('occurredAt {"occurredAt[gte]":"2026-11-01","kind":"create"} true')).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "clear" }));
    expect(moves[3]).toEqual(["/grid", { replace: true }]);
  });

  it("ignores a sort or a filter of a hand-edited address that the list does not declare", () => {
    shellAt(
      "?sort=-secret,kind,-occurredAt,occurredAt&filter[secret]=x&filter[kind]=update",
      () => undefined,
    );
    // Only occurredAt is sortable, once, with the first direction; only declared filters are read.
    expect(screen.getByText('-occurredAt {"kind":"update"} true')).toBeTruthy();
  });

  it("falls back to the default sort when the address names no declared sort, and keeps an empty one as none", () => {
    const view = shellAt("?sort=secret", () => undefined);
    expect(screen.getByText("-occurredAt {} false")).toBeTruthy();
    view.at("?sort=");
    expect(screen.getByText("{} false")).toBeTruthy();
  });

  it("keeps the state as plain state without an address, and its key changes with the sort and the filters", () => {
    const { result } = renderHook(() =>
      useGridQuery({ sortable: ["name", "createdAt"], filterable: ["name"] }),
    );
    const first = result.current.key;
    act(() => {
      result.current.onSortChange([
        { id: "name", desc: true },
        { id: "createdAt", desc: false },
      ]);
    });
    expect(result.current.sort).toEqual([
      { id: "name", desc: true },
      { id: "createdAt", desc: false },
    ]);
    expect(result.current.apiSort).toEqual(["-name", "createdAt"]);
    expect(result.current.key).not.toBe(first);
    const second = result.current.key;
    act(() => {
      result.current.onFiltersChange({ name: "gear" });
    });
    expect(result.current.key).not.toBe(second);
    act(() => {
      result.current.clear();
    });
    expect(result.current.key).toBe(first);
  });

  it("keeps the search in the address when the list is searchable, trims it for the client and clears it", () => {
    const moves: unknown[][] = [];
    const registry = createModuleRegistry<ComponentType>();
    function Search(): React.ReactNode {
      const grid = useGridQuery({ sortable: ["name"], filterable: ["kind"], searchable: true });
      return (
        <div>
          <input
            aria-label="search"
            value={grid.search}
            onChange={(event) => {
              grid.onSearchChange(event.target.value);
            }}
          />
          <button type="button" onClick={grid.clear}>
            clear
          </button>
          <p>
            {JSON.stringify(grid.apiQuery)} {String(grid.filtered)}
          </p>
        </div>
      );
    }
    registry.register({
      name: "Search",
      routes: [{ id: "search.list", path: "/search", component: Search }],
    });
    const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
    const access = createAccess({ tenantId: "t", permissions: [], features: {} });
    const element = (q: string) => (
      <I18nProvider translator={translator}>
        <Shell
          registry={registry}
          access={access}
          path="/search"
          search={q}
          onNavigate={(...args: unknown[]) => moves.push(args)}
          title="Eolent"
        />
      </I18nProvider>
    );
    const view = render(element(""));
    expect(screen.getByText("{} false")).toBeTruthy();

    // Typing replaces the history entry, as every filter does, so Back leaves the page.
    fireEvent.change(screen.getByRole("textbox", { name: "search" }), { target: { value: " jana " } });
    expect(moves[0]).toEqual(["/search?q=+jana+", { replace: true }]);

    view.rerender(element("?q=+jana+&filter[kind]=a"));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "search" }).value).toBe(" jana ");
    expect(screen.getByText('{"q":"jana"} true')).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "clear" }));
    expect(moves[1]).toEqual(["/search", { replace: true }]);

    // A search of blanks is no search.
    view.rerender(element("?q=+++"));
    expect(screen.getByText("{} false")).toBeTruthy();
  });

  it("ignores the search when the list is not searchable, and a new search changes the key", () => {
    const plain = renderHook(() => useGridQuery({ sortable: [], filterable: [] }));
    act(() => {
      plain.result.current.onSearchChange("x");
    });
    expect(plain.result.current.search).toBe("");
    expect(plain.result.current.apiQuery).toEqual({});

    const { result } = renderHook(() => useGridQuery({ sortable: [], filterable: [], searchable: true }));
    const first = result.current.key;
    act(() => {
      result.current.onSearchChange("gear");
    });
    expect(result.current.key).not.toBe(first);
    expect(result.current.filtered).toBe(true);
    act(() => {
      result.current.clear();
    });
    expect(result.current.key).toBe(first);
    expect(result.current.search).toBe("");
  });

  it("types the result for the client's options, and refuses what the description does not declare", () => {
    const never = () => {
      const client = createClient({ baseUrl: "https://api.example.com" });
      const grid = renderHook(() =>
        useGridQuery<SortableProperties["/api/v1/widgets"], FilterableProperties["/api/v1/widgets"]>({
          sortable: ["name"],
          filterable: ["name"],
        }),
      ).result.current;
      void client.get("/api/v1/widgets", { sort: grid.apiSort, filter: grid.apiFilter });
      renderHook(() =>
        useGridQuery<SortableProperties["/api/v1/widgets"], FilterableProperties["/api/v1/widgets"]>({
          // @ts-expect-error widgets cannot be sorted by size
          sortable: ["size"],
          filterable: ["name"],
        }),
      );
    };
    expect(never).toBeTypeOf("function");
  });
});
