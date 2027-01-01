// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { ApiError } from "@eolent/api-client";
import type { GridColumn } from "@eolent/ui";
import { exportValueOf, wholeNumberCell } from "./list-export.tsx";
import { ListPage, pageParameters } from "./list-page.tsx";
import type { ListQuery } from "./list-page.tsx";
import { ToastProvider } from "./toast.tsx";
import type { ExportSheet } from "./xlsx.ts";

// The writer has its own tests (tests/xlsx.test.ts); here it gives back what it was asked to write.
const written: ExportSheet[] = [];
vi.mock("./xlsx.ts", () => ({
  writeXlsx: (sheet: ExportSheet) => {
    written.push(sheet);
    return Promise.resolve(new Blob(["x"]));
  },
}));

interface Contract {
  readonly id: string;
  readonly name: string;
  readonly signedOn: string;
  readonly price: number;
}

type Query = ListQuery<"name", "name">;

const contract = (index: number): Contract => ({
  id: String(index),
  name: `Contract ${String(index)}`,
  signedOn: "2026-12-16",
  price: index,
});

const columns: readonly GridColumn<Contract>[] = [
  { id: "name", header: "Name", sortable: true, filter: { kind: "text" }, cell: (row) => <b>{row.name}</b> },
  { id: "signedOn", header: "Signed", cell: () => "Dec 16, 2026" },
  { id: "price", header: "Price", cell: (row) => `${String(row.price)} CZK`, initiallyHidden: true },
];

const downloads: string[] = [];

beforeEach(() => {
  // jsdom has no showModal and close: the stubs set the `open` attribute like a browser and fire the close event.
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  written.length = 0;
  downloads.length = 0;
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A backend of `size` contracts, paged as the API pages; `total: false` is a screen that does not pass `includeTotal` on and asks for 25 rows whatever the export wants. */
function backend(size: number, options: { readonly total?: boolean } = {}) {
  const queries: Query[] = [];
  const load = (
    query: Query,
  ): Promise<{
    items: readonly Contract[];
    nextCursor: string | null;
    totalCount?: number;
  }> => {
    queries.push(query);
    const passes = options.total !== false;
    const { limit, cursor, includeTotal } = passes
      ? pageParameters(query, 25)
      : { limit: 25, cursor: query.cursor, includeTotal: undefined };
    const from = Number(cursor ?? "0");
    const to = Math.min(from + limit, size);
    return Promise.resolve({
      items: Array.from({ length: to - from }, (_, index) => contract(from + index)),
      nextCursor: to < size ? String(to) : null,
      ...(includeTotal === true ? { totalCount: size } : {}),
    });
  };
  return { queries, load };
}

function Contracts(props: {
  readonly load: (query: Query, signal: AbortSignal) => ReturnType<ReturnType<typeof backend>["load"]>;
  readonly exportLimit?: number;
  readonly exportable?: boolean;
  readonly exportLeftOut?: readonly string[];
}) {
  return (
    <ToastProvider>
      <ListPage<Contract, "name", "name">
        title="Contracts: all"
        sortable={["name"]}
        filterable={["name"]}
        base="/contracts"
        columns={columns}
        getRowId={(row) => row.id}
        empty={{ none: "No contracts." }}
        {...props}
      />
    </ToastProvider>
  );
}

const button = (): HTMLElement => screen.getByRole("button", { name: "Export to Excel" });
async function ready(): Promise<void> {
  await waitFor(() => {
    expect((button() as HTMLButtonElement).disabled).toBe(false);
  });
}

describe("Export to Excel", () => {
  it("writes every row, not only the loaded page, with the columns shown and typed values", async () => {
    const { load, queries } = backend(450);
    render(<Contracts load={load} />);
    await ready();
    fireEvent.click(button());
    await waitFor(() => {
      expect(downloads).toHaveLength(1);
    });
    expect(written[0]?.name).toBe("Contracts: all");
    expect(written[0]?.headers).toEqual(["Name", "Signed"]);
    expect(written[0]?.rows).toHaveLength(450);
    expect(written[0]?.rows[449]).toEqual(["Contract 449", { date: "2026-12-16" }]);
    expect(downloads[0]).toMatch(/^Contracts all \d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(queries.slice(1).map((query) => [query.limit, query.cursor, query.includeTotal])).toEqual([
      [200, undefined, true],
      [200, "200", undefined],
      [200, "400", undefined],
    ]);
    expect(await screen.findByText("Exported rows: 450")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancel export" })).toBeNull();
  });

  it("follows the columns menu, the sort and the filter", async () => {
    const { load, queries } = backend(3);
    render(<Contracts load={load} />);
    await ready();
    fireEvent.click(screen.getByLabelText("Price"));
    fireEvent.click(screen.getByLabelText("Signed"));
    fireEvent.click(screen.getByRole("button", { name: "Name" }));
    fireEvent.change(screen.getByLabelText("Filter by Name"), { target: { value: "Con" } });
    await waitFor(() => {
      expect(queries.at(-1)?.filter).toEqual({ name: "Con" });
    });
    await ready();
    fireEvent.click(button());
    await waitFor(() => {
      expect(downloads).toHaveLength(1);
    });
    expect(written[0]?.headers).toEqual(["Name", "Price"]);
    expect(written[0]?.rows[2]).toEqual(["Contract 2", 2]);
    expect(queries.at(-1)).toMatchObject({ sort: ["name"], filter: { name: "Con" }, limit: 200 });
  });

  it("asks before it cuts a list longer than the limit, and exports nothing when refused", async () => {
    const { load, queries } = backend(450);
    render(<Contracts load={load} exportLimit={300} />);
    await ready();
    fireEvent.click(button());
    expect(await screen.findByText(/It has 450 rows and an export holds at most 300\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(downloads).toEqual([]);
    expect(queries).toHaveLength(2);
    fireEvent.click(button());
    fireEvent.click(await screen.findByRole("button", { name: "Export the first 300" }));
    await waitFor(() => {
      expect(written[0]?.rows).toHaveLength(300);
    });
  });

  it("notices the limit on the way when the screen does not ask for the total", async () => {
    const { load } = backend(60, { total: false });
    render(<Contracts load={load} exportLimit={30} />);
    await ready();
    fireEvent.click(button());
    fireEvent.click(await screen.findByRole("button", { name: "Export the first 30" }));
    await waitFor(() => {
      expect(written[0]?.rows).toHaveLength(30);
    });
  });

  it("does not ask when the list is exactly as long as the limit", async () => {
    for (const total of [true, false]) {
      written.length = 0;
      const { load } = backend(50, { total });
      render(<Contracts load={load} exportLimit={50} />);
      await ready();
      fireEvent.click(button());
      await waitFor(() => {
        expect(written[0]?.rows).toHaveLength(50);
      });
      cleanup();
    }
  });

  it("saves nothing when a page fails, and says why", async () => {
    const { load } = backend(450);
    render(
      <Contracts
        load={(query) =>
          query.cursor === "200"
            ? Promise.reject(
                new ApiError({
                  type: "about:blank",
                  status: 503,
                  code: "Eolent.Unavailable",
                  title: "Not now",
                  traceId: "t1",
                }),
              )
            : load(query)
        }
      />,
    );
    await ready();
    fireEvent.click(button());
    expect(await screen.findByText("Not now")).toBeTruthy();
    expect(downloads).toEqual([]);
    expect(screen.queryByRole("button", { name: "Cancel export" })).toBeNull();
  });

  it("shows the progress and can be cancelled, silently and at once; a second press starts nothing", async () => {
    const { load, queries } = backend(450);
    let aborted = false;
    render(
      <Contracts
        load={(query, signal) =>
          query.cursor === "200"
            ? new Promise((_, reject) => {
                queries.push(query);
                signal.addEventListener("abort", () => {
                  aborted = true;
                  reject(new Error("aborted"));
                });
              })
            : load(query)
        }
      />,
    );
    await ready();
    fireEvent.click(button());
    expect(await screen.findByText("Exporting… 200 of 450 rows")).toBeTruthy();
    const calls = queries.length;
    fireEvent.click(button());
    expect(queries).toHaveLength(calls);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cancel export" }));
      await Promise.resolve();
    });
    expect(aborted).toBe(true);
    expect(screen.queryByText(/Exporting/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(downloads).toEqual([]);
  });

  it("stops when the page is left", async () => {
    const { load } = backend(450);
    let left: AbortSignal | undefined;
    const Page = () => {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
            }}
          >
            Leave
          </button>
          {open ? (
            <Contracts
              load={(query, signal) => {
                if (query.cursor === "200") {
                  left = signal;
                  return new Promise(() => undefined);
                }
                return load(query);
              }}
            />
          ) : null}
        </>
      );
    };
    render(<Page />);
    await ready();
    fireEvent.click(button());
    await waitFor(() => {
      expect(left).toBeDefined();
    });
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    expect(left?.aborted).toBe(true);
  });

  it("is off for an empty list and gone when the screen says so", async () => {
    const { load } = backend(0);
    const view = render(<Contracts load={load} />);
    expect(await screen.findByText("No contracts.")).toBeTruthy();
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    view.rerender(<Contracts load={load} exportable={false} />);
    expect(screen.queryByRole("button", { name: "Export to Excel" })).toBeNull();
  });
});

describe("exportValueOf", () => {
  const value = (row: object, column: Partial<GridColumn<object>>) =>
    exportValueOf({ id: "a", header: "A", cell: () => null, ...column }, row);

  it("takes the column's own value first, also an empty one", () => {
    expect(value({ a: 1 }, { value: () => "one" })).toBe("one");
    expect(value({ a: 1 }, { value: () => undefined })).toBeUndefined();
  });

  it("keeps the type of a property, however the cell writes it", () => {
    expect(value({ a: 12.5 }, { cell: () => "12,50 Kč" })).toBe(12.5);
    expect(value({ a: false }, { cell: () => "No" })).toBe(false);
    expect(value({ a: "2026-12-16" }, { cell: () => "16. 12." })).toEqual({ date: "2026-12-16" });
    for (const moment of ["2026-12-16T09:30:00Z", "2026-12-16T09:30:00.1234567Z", "2026-12-16T09:30+01:00"]) {
      expect(value({ a: moment }, {})).toEqual({ dateTime: moment });
    }
  });

  it("takes the text of the cell, then the property, also a nested one", () => {
    expect(value({ a: "open" }, { cell: () => "Otevřená" })).toBe("Otevřená");
    expect(value({ a: ["x", "y"] }, { cell: () => 2 })).toBe(2);
    expect(value({ a: "open" }, { cell: () => <b>Open</b> })).toBe("open");
    expect(value({ a: { b: "in" } }, { id: "a.b" })).toBe("in");
    expect(value({ a: { b: "in" } }, {})).toBeUndefined();
  });

  it("does without a cell that only a grid can draw", () => {
    const cell = (): string => {
      throw new Error("Invalid hook call.");
    };
    expect(value({ a: "raw" }, { cell })).toBe("raw");
  });
});

describe("the names of linked records in an export", () => {
  interface Order {
    readonly id: string;
    readonly customerId: string | null;
    readonly payerId: string | null;
  }
  const orders: readonly Order[] = [
    { id: "1", customerId: "a", payerId: "b" },
    { id: "2", customerId: "b", payerId: null },
    { id: "3", customerId: "gone", payerId: "a" },
  ];
  const orderColumns: readonly GridColumn<Order>[] = [
    { id: "customerId", header: "Customer", cell: (row) => <a href="/x">{row.customerId}</a> },
    { id: "payerId", header: "Payer", cell: (row) => <a href="/x">{row.payerId}</a> },
  ];
  const names = new Map([
    ["a", "Alpha"],
    ["b", "Beta"],
  ]);

  it("writes names for ids, reads a record once for two columns, and says how many ids stayed", async () => {
    const many = vi.fn((ids: readonly string[]) =>
      Promise.resolve(new Map([...names].filter(([id]) => ids.includes(id)))),
    );
    const reader = { one: () => Promise.reject(new Error("not used")), many };
    render(
      <ToastProvider>
        <ListPage<Order, never, never>
          title="Orders"
          sortable={[]}
          filterable={[]}
          base="/orders"
          columns={orderColumns}
          exportNames={{ customerId: reader, payerId: reader }}
          getRowId={(row) => row.id}
          empty={{ none: "No orders." }}
          load={() => Promise.resolve({ items: orders, nextCursor: null })}
        />
      </ToastProvider>,
    );
    await ready();
    fireEvent.click(button());
    await waitFor(() => {
      expect(downloads).toHaveLength(1);
    });
    expect(written[0]?.rows).toEqual([
      ["Alpha", "Beta"],
      ["Beta", undefined],
      ["gone", "Alpha"],
    ]);
    expect(many).toHaveBeenCalledTimes(1);
    expect([...(many.mock.calls[0]?.[0] ?? [])].sort()).toEqual(["a", "b", "gone"]);
    await screen.findByText(/Linked records left as an id.*: 1$/);
  });

  it("says which fields the list does not carry, so the file does not have them", async () => {
    render(<Contracts load={backend(2).load} exportLeftOut={["Body", "Terms"]} />);
    await ready();
    fireEvent.click(button());
    await screen.findByText("Exported rows: 2. Not in the file: Body, Terms");
  });
});

describe("a 64-bit whole number in the file", () => {
  it.each([
    ["42", 42],
    ["-5", -5],
    [7, 7],
    ["999999999999999", 999999999999999],
    // A spreadsheet keeps 15 digits: a longer number stays text, every digit of it.
    ["9007199254740993", "9007199254740993"],
    ["-9223372036854775808", "-9223372036854775808"],
    ["", undefined],
    [null, undefined],
  ] as const)("%s", (sent, held) => {
    expect(wholeNumberCell(sent)).toBe(held);
  });
});
