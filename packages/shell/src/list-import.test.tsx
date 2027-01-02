// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { Access } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { ImportSettingsProvider, ListImport } from "./list-import.tsx";
import type { ImportAnswer, ImportDescription, ImportRequestOptions } from "./import-types.ts";
import { ListPage } from "./list-page.tsx";
import { ToastProvider } from "./toast.tsx";
import { writeXlsx } from "./xlsx.ts";
import type { ExportSheet, ExportValue } from "./xlsx.ts";

// The shell's sources have no types of Node; the name in a variable keeps them out.
const nodeBuffer = ["node", "buffer"].join(":");
const node = (await import(/* @vite-ignore */ nodeBuffer)) as { Blob: typeof Blob; File: typeof File };

interface Sent {
  readonly rows: readonly Readonly<Record<string, unknown>>[];
  readonly options: ImportRequestOptions;
}

const downloads: { name: string; blob: Blob }[] = [];
let lastBlob = new Blob();

beforeEach(() => {
  // jsdom's Blob has no stream(), which every browser's has and the workbook writer uses.
  vi.stubGlobal("Blob", node.Blob);
  vi.stubGlobal("File", node.File);
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  downloads.length = 0;
  URL.createObjectURL = (blob) => {
    lastBlob = blob as Blob;
    return "blob:x";
  };
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, blob: lastBlob });
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const permissions = ["Contracts.Contracts.Import", "Contracts.Contracts.Create"];

function setup(
  answer: (sent: Sent) => ImportAnswer | Promise<ImportAnswer>,
  options: {
    granted?: readonly string[];
    keyName?: string | readonly string[] | undefined;
    maxRows?: number;
  } = {},
) {
  const sent: Sent[] = [];
  const loads = vi.fn(() => Promise.resolve({ items: [] as { id: string }[], nextCursor: null }));
  const keyName = "keyName" in options ? options.keyName : "number";
  const description: ImportDescription = {
    permissions,
    columns: [
      { name: "number", label: "Number", type: "string", required: true },
      { name: "amount", label: "Amount", type: "decimal" },
      { name: "partnerId", label: "Partner", type: "guid", textName: "partner" },
    ],
    ...(keyName === undefined ? {} : { keyName }),
    run: async (rows, request) => {
      sent.push({ rows, options: request });
      return answer({ rows, options: request });
    },
  };
  const granted = new Set(options.granted ?? permissions);
  render(
    <AccessProvider
      access={
        {
          tenantId: "t",
          tenancy: "multi",
          isSingleTenant: false,
          has: (permission: string) => granted.has(permission),
          hasAny: (any: readonly string[]) => any.some((permission) => granted.has(permission)),
          feature: () => undefined,
          meets: () => true,
        } as unknown as Access
      }
    >
      <ToastProvider>
        <ImportSettingsProvider maxRows={options.maxRows ?? 5000}>
          <ListPage<{ id: string }, never, never>
            title="Contracts"
            sortable={[]}
            filterable={[]}
            base="/contracts"
            load={loads}
            columns={[{ id: "id", header: "Id", cell: (row) => row.id }]}
            getRowId={(row) => row.id}
            empty={{ none: "No contracts." }}
            exportable={false}
            importRows={description}
          />
        </ImportSettingsProvider>
      </ToastProvider>
    </AccessProvider>,
  );
  return { sent, loads };
}

const file = async (rows: readonly (readonly ExportValue[])[], headers = ["Number", "Amount", "Partner"]) => {
  const sheet: ExportSheet = { name: "Contracts", headers, rows };
  return new File([await writeXlsx(sheet)], "contracts.xlsx");
};

const click = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole("button", { name }));
};

async function choose(chosen: File): Promise<void> {
  click("Import from Excel");
  fireEvent.change(await screen.findByLabelText("Choose an Excel file (.xlsx)", { selector: "input" }), {
    target: { files: [chosen] },
  });
}
const input = (): HTMLElement => screen.getByLabelText("Choose an Excel file (.xlsx)", { selector: "input" });

const ok = ({ rows, options }: Sent): ImportAnswer => ({
  [options.dryRun ? "wouldCreate" : "created"]: rows.length,
  skipped: 0,
  errors: [],
});

describe("Import from Excel", () => {
  it("is offered only with every permission of the description", () => {
    setup(ok, { granted: ["Contracts.Contracts.Create"] });
    expect(screen.queryByRole("button", { name: "Import from Excel" })).toBeNull();
  });

  it("checks without writing, then creates once confirmed, and loads the list again", async () => {
    const { sent, loads } = setup(ok);
    await choose(
      await file([
        ["007", 1.5, "Acme"],
        ["008", null, null],
      ]),
    );
    expect(await screen.findByText("2 records will be created.")).toBeTruthy();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.rows).toEqual([{ number: "007", amount: 1.5, partner: "Acme" }, { number: "008" }]);
    expect(sent[0]?.options.dryRun).toBe(true);
    expect(sent[0]?.options.idempotencyKey).toBeUndefined();
    const before = loads.mock.calls.length;
    click("Import 2 records");
    await waitFor(() => {
      expect(screen.getAllByText("2 records were created.").length).toBeGreaterThan(0);
    });
    expect(sent[1]?.options.dryRun).toBe(false);
    expect(sent[1]?.options.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(() => {
      expect(loads.mock.calls.length).toBeGreaterThan(before);
    });
    expect(screen.queryByRole("button", { name: /^Import \d/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Choose an Excel file (.xlsx)" })).toBeNull();
    expect(screen.getByText("File: contracts.xlsx")).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Close");
  });

  it("creates nothing twice: a second press does nothing and a repeat sends the same key", async () => {
    let attempts = 0;
    const { sent } = setup((request) => {
      if (!request.options.dryRun) {
        attempts += 1;
        if (attempts === 1) {
          return Promise.reject(new TypeError("Failed to fetch"));
        }
      }
      return ok(request);
    });
    await choose(await file([["1", null, null]]));
    const confirm = await screen.findByRole("button", { name: "Import 1 record" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await screen.findByRole("alert");
    expect(sent).toHaveLength(2);
    click("Import 1 record");
    await waitFor(() => {
      expect(sent).toHaveLength(3);
    });
    expect(sent[2]?.options.idempotencyKey).toBe(sent[1]?.options.idempotencyKey);
  });

  it("keeps the template away while a check or a create runs, so nothing hides what came of it", async () => {
    const open: (() => void)[] = [];
    const { sent } = setup(
      (request) =>
        new Promise((resolve) => {
          open.push(() => {
            resolve(ok(request));
          });
        }),
    );
    const template = () => screen.getByRole<HTMLButtonElement>("button", { name: "Download the template" });
    await choose(await file([["1", null, null]]));
    await waitFor(() => {
      expect(open).toHaveLength(1);
    });
    expect(template().disabled).toBe(true);
    open[0]?.();
    const confirm = await screen.findByRole("button", { name: "Import 1 record" });
    await waitFor(() => {
      expect(template().disabled).toBe(false);
    });
    fireEvent.click(confirm);
    await waitFor(() => {
      expect(open).toHaveLength(2);
    });
    expect(template().disabled).toBe(true);
    fireEvent.click(template());
    open[1]?.();
    await waitFor(() => {
      expect(screen.getAllByText("1 record was created.").length).toBeGreaterThan(0);
    });
    expect(sent[1]?.options.signal.aborted).toBe(false);
    expect(downloads).toHaveLength(0);
  });

  it("shows the errors with the row of the sheet, offers them as a file and no import", async () => {
    setup(() => ({
      wouldCreate: 0,
      skipped: 0,
      errors: [
        {
          row: 2,
          field: "partnerId",
          code: "Eolent.Validation.Invalid",
          detail: "No partner is called Nobody.",
        },
        { row: 1, field: "amount", code: "Eolent.Validation.Required", detail: null },
      ],
      errorsTruncated: true,
    }));
    await choose(await file([["1", "abc", null], [], ["2", 2, "Nobody"]]));
    expect(await screen.findByText(/2 rows are wrong/)).toBeTruthy();
    const rows = screen
      .getAllByRole("row")
      .map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent))
      .filter((cells) => cells.length === 4);
    // The amount of sheet row 2 is wrong here already; the server's word about the same cell is not repeated.
    expect(rows).toEqual([
      ["2", "Amount", "abc", "Not a number that can be read in one way. Write it like 1,234.50."],
      ["4", "Partner", "Nobody", "No partner is called Nobody."],
    ]);
    expect(screen.getByText("There are more errors than the server listed.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Import \d/ })).toBeNull();
    click("Download the errors");
    await waitFor(() => {
      expect(downloads).toHaveLength(1);
    });
    expect(downloads[0]?.name).toBe("Errors.xlsx");
    const { readSheetContents } = await import("./xlsx-read.ts");
    const written = await readSheetContents(downloads[0]?.blob ?? new Blob());
    expect(written.rows[0]).toEqual(["Row", "Column", "In the file", "What is wrong"]);
    expect(written.rows[2]).toEqual([expect.anything(), "Partner", "Nobody", "No partner is called Nobody."]);
    expect(screen.getByRole("button", { name: "Check again" })).toBeTruthy();
  });

  it("names the chosen file until another is chosen, and reads the same file again", async () => {
    const { sent } = setup(ok);
    click("Import from Excel");
    expect(screen.queryByText(/^File:/)).toBeNull();
    const same = await file([["1", null, null]]);
    fireEvent.change(input(), { target: { files: [same] } });
    await screen.findByRole("button", { name: "Import 1 record" });
    const chooser = screen.getByRole("button", { name: "Choose an Excel file (.xlsx)" });
    const name = screen.getByText("File: contracts.xlsx");
    expect(chooser.getAttribute("aria-describedby")).toBe(name.id);
    expect(name.closest('[role="status"]')).toBeTruthy();
    fireEvent.change(input(), { target: { files: [same] } });
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    fireEvent.change(input(), { target: { files: [new File(["x"], "other.xlsx")] } });
    expect(await screen.findByText("File: other.xlsx")).toBeTruthy();
    expect(screen.queryByText("File: contracts.xlsx")).toBeNull();
  });

  it("says which rows the key skips, and warns where nothing tells records apart", async () => {
    setup(() => ({ wouldCreate: 1, skipped: 2, errors: [] }));
    expect(screen.queryByText(/already exists/)).toBeNull();
    await choose(await file([["1", null, null]]));
    expect(await screen.findByText("2 rows are skipped: their records are already there.")).toBeTruthy();
    expect(screen.getByText("A row whose Number already exists is skipped.")).toBeTruthy();
    expect(screen.queryByText(/creates the rows again/)).toBeNull();
    cleanup();
    setup(ok, { keyName: undefined });
    await choose(await file([["1", null, null]]));
    expect(await screen.findByText(/creates the rows again/)).toBeTruthy();
  });

  it("names every property of a key that several decide together", async () => {
    setup(ok, { keyName: ["number", "amount"] });
    await choose(await file([["1", null, null]]));
    expect(
      await screen.findByText(
        "A row is skipped when a record with the same Number and Amount already exists.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/creates the rows again/)).toBeNull();
  });

  it("says what to do with a file that is not a workbook", async () => {
    const { sent } = setup(ok);
    await choose(new File(["Number;Amount\n1;2"], "contracts.csv"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "A .csv file cannot be imported. Save it as",
    );
    fireEvent.change(input(), { target: { files: [new File(["x"], "contracts.ods")] } });
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "This is not an Excel workbook (.xlsx). Save it as",
      );
    });
    fireEvent.change(input(), { target: { files: [new File(["x"], "broken.xlsx")] } });
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("The file could not be read. Save it as");
    });
    expect(sent).toHaveLength(0);
  });

  it("tells rows that are one record in the file from a record that is there already", async () => {
    const duplicate = (row: number) => ({ row, field: "number", code: "Eolent.Validation.Duplicate" });
    setup(() => ({
      wouldCreate: 0,
      skipped: 0,
      errors: [duplicate(1), duplicate(2), duplicate(3)],
    }));
    await choose(await file([["A-1", null, null], ["B-2", null, null], [], ["a-1 ", null, null]]));
    await screen.findByText(/3 rows are wrong/);
    expect(
      screen.getAllByText("Rows 2, 5 of the file are the same record. Keep at most one of them."),
    ).toHaveLength(2);
    expect(screen.getByText("A record with this value is already there.")).toBeTruthy();
  });

  it("is offered on a page that lays itself out, with `ListImport`", async () => {
    const onImported = vi.fn();
    render(
      <AccessProvider access={{ has: () => true } as unknown as Access}>
        <ToastProvider>
          <ListImport
            title="Contracts"
            description={{
              permissions,
              columns: [{ name: "number", label: "Number", type: "string" }],
              run: (rows, request) => Promise.resolve(ok({ rows, options: request })),
            }}
            onImported={onImported}
          />
        </ToastProvider>
      </AccessProvider>,
    );
    await choose(await file([["1"]], ["Number"]));
    fireEvent.click(await screen.findByRole("button", { name: "Import 1 record" }));
    await waitFor(() => {
      expect(onImported).toHaveBeenCalledOnce();
    });
  });

  it("sends nothing for a file with wrong columns or more rows than the limit", async () => {
    const { sent } = setup(ok, { maxRows: 1 });
    await choose(await file([["1", null]], ["Number", "Colour"]));
    expect((await screen.findByRole("alert")).textContent).toContain("Colour");
    fireEvent.change(input(), {
      target: { files: [await file([["1"], ["2"]], ["Number"])] },
    });
    expect(
      await screen.findByText("The file has 2 rows and the limit is 1. Split it into smaller files."),
    ).toBeTruthy();
    fireEvent.change(input(), {
      target: { files: [new File(["no workbook"], "a.xlsx")] },
    });
    expect(await screen.findByText(/could not be read/)).toBeTruthy();
    expect(sent).toHaveLength(0);
  });

  it.each([
    [413, "Eolent.PayloadTooLarge", undefined, "The file is too large. Split it into smaller files."],
    [403, "Eolent.Forbidden", undefined, "You are not allowed to import into this list."],
    [
      400,
      "Eolent.Validation",
      [{ pointer: "/rows", code: "Eolent.Validation.OutOfRange" }],
      "The server takes fewer rows at once than this file has. Split it into smaller files.",
    ],
  ])("answers %i in plain words", async (status, code, errors, words) => {
    setup(() =>
      Promise.reject(
        new ApiError({
          type: "about:blank",
          title: "No",
          status,
          code,
          traceId: "t",
          ...(errors ? { errors: errors as unknown as Record<string, never>[] } : {}),
        }),
      ),
    );
    await choose(await file([["1", null, null]]));
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Import \d/ })).toBeNull();
  });

  it("downloads a template with the header only", async () => {
    setup(ok);
    click("Import from Excel");
    click("Download the template");
    await waitFor(() => {
      expect(downloads).toHaveLength(1);
    });
    expect(downloads[0]?.name).toBe("Contracts template.xlsx");
    const { readSheetContents } = await import("./xlsx-read.ts");
    expect((await readSheetContents(downloads[0]?.blob ?? new Blob())).rows).toEqual([
      ["Number", "Amount", "Partner"],
    ]);
  });

  it("reads a line break that the file holds as CR LF as one line feed", async () => {
    const { readSheetContents } = await import("./xlsx-read.ts");
    const written = await file([["first\r\nsecond", 1, "third\nfourth"]]);
    expect((await readSheetContents(written)).rows[1]).toEqual([
      "first\nsecond",
      { number: "1" },
      "third\nfourth",
    ]);
  });
});
