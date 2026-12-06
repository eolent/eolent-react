// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataGrid } from "./index.ts";
import type { DataGridLabels, GridColumn, GridSort } from "./index.ts";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly status: string;
}

const rows: readonly Person[] = [
  { id: "1", name: "Ada", status: "active" },
  { id: "2", name: "Bob", status: "inactive" },
];

const labels: DataGridLabels = {
  filterBy: (header) => `Filter ${header}`,
  from: (header) => `${header} from`,
  to: (header) => `${header} to`,
  any: "Any",
  columns: "Columns",
  loading: "Loading",
};

const columns: readonly GridColumn<Person>[] = [
  {
    id: "name",
    header: "Name",
    cell: (p) => p.name,
    sortable: true,
    filter: { kind: "text" },
    hideable: false,
  },
  {
    id: "status",
    header: "Status",
    cell: (p) => p.status,
    sortable: true,
    filter: {
      kind: "select",
      options: [
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
    },
  },
  { id: "createdAt", header: "Created", cell: () => "x", filter: { kind: "range", type: "date" } },
  { id: "plain", header: "Plain", cell: () => "p" },
];

afterEach(cleanup);

describe("DataGrid", () => {
  it("shows sort buttons only on sortable columns, with aria-sort", () => {
    render(
      <DataGrid
        columns={columns}
        rows={rows}
        getRowId={(p) => p.id}
        labels={labels}
        sort={[{ id: "name", desc: true }]}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort")).toBe("descending");
    expect(screen.getByRole("columnheader", { name: "Status" }).getAttribute("aria-sort")).toBe("none");
    expect(screen.getByRole("columnheader", { name: "Plain" }).getAttribute("aria-sort")).toBeNull();
    expect(screen.queryByRole("button", { name: "Plain" })).toBeNull();
  });

  it("cycles ascending, descending, none and adds a column with Shift", () => {
    const onSortChange = vi.fn<(sort: readonly GridSort[]) => void>();
    const { rerender } = render(
      <DataGrid
        columns={columns}
        rows={rows}
        getRowId={(p) => p.id}
        labels={labels}
        sort={[]}
        onSortChange={onSortChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Name" }));
    expect(onSortChange).toHaveBeenLastCalledWith([{ id: "name", desc: false }]);
    rerender(
      <DataGrid
        columns={columns}
        rows={rows}
        getRowId={(p) => p.id}
        labels={labels}
        sort={[{ id: "name", desc: false }]}
        onSortChange={onSortChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Name" }));
    expect(onSortChange).toHaveBeenLastCalledWith([{ id: "name", desc: true }]);
    rerender(
      <DataGrid
        columns={columns}
        rows={rows}
        getRowId={(p) => p.id}
        labels={labels}
        sort={[{ id: "name", desc: true }]}
        onSortChange={onSortChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Name" }));
    expect(onSortChange).toHaveBeenLastCalledWith([]);
    fireEvent.click(screen.getByRole("button", { name: "Status" }), { shiftKey: true });
    expect(onSortChange).toHaveBeenLastCalledWith([
      { id: "name", desc: true },
      { id: "status", desc: false },
    ]);
  });

  it("reports select and range filters as the changed keys", () => {
    const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
    render(
      <DataGrid
        columns={columns}
        rows={rows}
        getRowId={(p) => p.id}
        labels={labels}
        onFiltersChange={onFiltersChange}
      />,
    );
    fireEvent.change(screen.getByLabelText("Filter Status"), { target: { value: "active" } });
    expect(onFiltersChange).toHaveBeenLastCalledWith({ status: "active" });
    fireEvent.change(screen.getByLabelText("Created from"), { target: { value: "2026-01-01" } });
    expect(onFiltersChange).toHaveBeenLastCalledWith({ "createdAt[gte]": "2026-01-01" });
    fireEvent.change(screen.getByLabelText("Created to"), { target: { value: "2026-02-01" } });
    expect(onFiltersChange).toHaveBeenLastCalledWith({ "createdAt[lte]": "2026-02-01" });
  });

  it("reports a text filter after the delay, once, and follows an outside change", () => {
    vi.useFakeTimers();
    try {
      const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
      const { rerender } = render(
        <DataGrid
          columns={columns}
          rows={rows}
          getRowId={(p) => p.id}
          labels={labels}
          onFiltersChange={onFiltersChange}
        />,
      );
      const box = screen.getByLabelText("Filter Name");
      fireEvent.change(box, { target: { value: "a" } });
      fireEvent.change(box, { target: { value: "ad" } });
      expect(onFiltersChange).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(onFiltersChange).toHaveBeenCalledTimes(1);
      expect(onFiltersChange).toHaveBeenCalledWith({ name: "ad" });
      rerender(
        <DataGrid
          columns={columns}
          rows={rows}
          getRowId={(p) => p.id}
          labels={labels}
          filters={{ name: "ad" }}
          onFiltersChange={onFiltersChange}
        />,
      );
      rerender(
        <DataGrid
          columns={columns}
          rows={rows}
          getRowId={(p) => p.id}
          labels={labels}
          filters={{}}
          onFiltersChange={onFiltersChange}
        />,
      );
      expect(screen.getByRole<HTMLInputElement>("searchbox", { name: "Filter Name" }).value).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not restart or repeat a text filter when the grid renders again", () => {
    vi.useFakeTimers();
    try {
      const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
      const grid = (loading: boolean) => (
        <DataGrid
          columns={columns}
          rows={rows}
          getRowId={(p) => p.id}
          labels={labels}
          loading={loading}
          onFiltersChange={onFiltersChange}
        />
      );
      const { rerender } = render(grid(false));
      fireEvent.change(screen.getByLabelText("Filter Name"), { target: { value: "ad" } });
      act(() => {
        vi.advanceTimersByTime(200);
      });
      rerender(grid(true));
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(onFiltersChange).toHaveBeenCalledTimes(1);
      expect(onFiltersChange).toHaveBeenCalledWith({ name: "ad" });
      rerender(grid(false));
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(onFiltersChange).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports the same text again after the filter was cleared outside", () => {
    vi.useFakeTimers();
    try {
      const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
      const grid = (filters: Readonly<Record<string, string>>) => (
        <DataGrid
          columns={columns}
          rows={rows}
          getRowId={(p) => p.id}
          labels={labels}
          filters={filters}
          onFiltersChange={onFiltersChange}
        />
      );
      const { rerender } = render(grid({}));
      fireEvent.change(screen.getByLabelText("Filter Name"), { target: { value: "ad" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      rerender(grid({ name: "ad" }));
      rerender(grid({}));
      fireEvent.change(screen.getByLabelText("Filter Name"), { target: { value: "ad" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(onFiltersChange).toHaveBeenCalledTimes(2);
      expect(onFiltersChange).toHaveBeenLastCalledWith({ name: "ad" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports clearing a text filter even when the caller does not feed the filters back", () => {
    vi.useFakeTimers();
    try {
      const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
      render(
        <DataGrid
          columns={columns}
          rows={rows}
          getRowId={(p) => p.id}
          labels={labels}
          onFiltersChange={onFiltersChange}
        />,
      );
      const box = screen.getByLabelText("Filter Name");
      fireEvent.change(box, { target: { value: "ad" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      fireEvent.change(box, { target: { value: "" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(onFiltersChange).toHaveBeenCalledTimes(2);
      expect(onFiltersChange).toHaveBeenLastCalledWith({ name: "" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("hides a column from the columns menu, but not one that is not hideable", () => {
    render(<DataGrid columns={columns} rows={rows} getRowId={(p) => p.id} labels={labels} />);
    const menu = screen.getByText("Columns").closest("details");
    expect(menu).not.toBeNull();
    expect(within(menu as HTMLElement).queryByLabelText("Name")).toBeNull();
    fireEvent.click(within(menu as HTMLElement).getByLabelText("Plain"));
    expect(screen.queryByRole("columnheader", { name: "Plain" })).toBeNull();
    expect(screen.queryByText("p")).toBeNull();
  });

  it("drops the filter and the sort of a column when it is hidden", () => {
    const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
    const onSortChange = vi.fn<(sort: readonly GridSort[]) => void>();
    const hideable: readonly GridColumn<Person>[] = [
      { id: "name", header: "Name", cell: (p) => p.name, hideable: false },
      { id: "status", header: "Status", cell: (p) => p.status, sortable: true, filter: { kind: "text" } },
      { id: "createdAt", header: "Created", cell: () => "x", filter: { kind: "range", type: "date" } },
    ];
    render(
      <DataGrid
        columns={hideable}
        rows={rows}
        getRowId={(p) => p.id}
        labels={labels}
        sort={[{ id: "status", desc: false }]}
        filters={{ status: "ac", "createdAt[gte]": "2026-01-01" }}
        onFiltersChange={onFiltersChange}
        onSortChange={onSortChange}
      />,
    );
    fireEvent.click(screen.getByLabelText("Status"));
    expect(onFiltersChange).toHaveBeenCalledWith({ status: "" });
    expect(onSortChange).toHaveBeenCalledWith([]);
    fireEvent.click(screen.getByLabelText("Created"));
    expect(onFiltersChange).toHaveBeenLastCalledWith({ "createdAt[gte]": "" });
  });

  it("marks the open row, shows the empty state and the loading state", () => {
    const { rerender } = render(
      <DataGrid columns={columns} rows={rows} getRowId={(p) => p.id} labels={labels} selectedId="2" />,
    );
    expect(screen.getByText("Bob").closest("tr")?.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Ada").closest("tr")?.getAttribute("aria-selected")).toBe("false");
    rerender(
      <DataGrid
        columns={columns}
        rows={[]}
        getRowId={(p) => p.id}
        labels={labels}
        empty={<p>Nothing here</p>}
      />,
    );
    expect(screen.getByText("Nothing here")).toBeTruthy();
    rerender(<DataGrid columns={columns} rows={[]} getRowId={(p) => p.id} labels={labels} loading />);
    expect(screen.getByRole("status").textContent).toBe("Loading");
  });
});
