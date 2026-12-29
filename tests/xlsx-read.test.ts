// The reader of the import on real workbooks of two writers: the kit's own (the export and the template) and the Open XML SDK (tests/fixtures/open-xml-sdk.xlsx: shared strings, its own date
// formats, formulas, an empty row left out, two sheets).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { ImportColumn } from "../packages/shell/src/import-types.ts";
import { headersOf, rowsOf } from "../packages/shell/src/import-rows.ts";
import { readSheetContents } from "../packages/shell/src/xlsx-read.ts";
import { writeXlsx } from "../packages/shell/src/xlsx.ts";

const sdk = new Blob([readFileSync(fileURLToPath(new URL("fixtures/open-xml-sdk.xlsx", import.meta.url)))]);

const t = (key: string): string =>
  ({ "shell.import.yes": "Ano", "shell.import.no": "Ne" })[key] ?? key.replace("shell.import.cell.", "");

const columns: readonly ImportColumn[] = [
  { name: "number", label: "Číslo", type: "string", required: true },
  { name: "title", label: "Název", type: "string" },
  { name: "amount", label: "Částka", type: "decimal" },
  { name: "signedOn", label: "Podepsáno", type: "date" },
  { name: "startsAt", label: "Začátek", type: "datetime" },
  { name: "active", label: "Platí", type: "bool" },
  { name: "partnerId", label: "Partner", type: "guid", textName: "partner" },
  { name: "count", label: "Počet", type: "int" },
];

describe("a workbook of the Open XML SDK", () => {
  it("is read with the first sheet, its sheet rows and the formulas that have no value", async () => {
    const contents = await readSheetContents(sdk);
    expect(contents.sheet).toBe("Smlouvy");
    expect(contents.otherSheets).toBe(1);
    expect(contents.rows).toHaveLength(5);
    // B5 is an error, C5 a formula nobody calculated.
    expect(contents.broken).toEqual([
      { row: 4, column: 1 },
      { row: 4, column: 2 },
    ]);
  });

  it("becomes the rows of the request, with the types of the columns", async () => {
    const result = rowsOf(await readSheetContents(sdk), columns, "cs", t);
    expect(result.problems).toEqual([]);
    expect(result.rowNumbers).toEqual([2, 4, 5]);
    expect(result.rows[0]).toEqual({
      number: "00123",
      title: "Žluťoučký kůň úpěl ďábelské ódy",
      amount: 0.3,
      signedOn: "2026-03-04",
      startsAt: new Date(2026, 2, 4, 15, 30).toISOString(),
      active: true,
      partner: "Škoda a syn",
      count: 7,
    });
    expect(result.rows[1]).toEqual({
      number: "456",
      title: "Smlouva 2",
      amount: 1234.5,
      signedOn: "2026-03-04",
      active: false,
      count: 3,
    });
    expect(result.rows[2]).toEqual({ number: "C-3", count: 10 });
    expect(result.errors).toEqual([
      { row: 5, column: "Název", value: "", message: "formula" },
      { row: 5, column: "Částka", value: "", message: "formula" },
    ]);
  });
});

describe("a workbook of the kit's own writer", () => {
  it("gives back what was written, leading zeros and all", async () => {
    const file = await writeXlsx({
      name: "Smlouvy",
      headers: ["Číslo", "Název", "Částka", "Podepsáno", "Začátek", "Platí", "Partner", "Počet"],
      rows: [
        [
          "007",
          "Řeřicha",
          1234.56,
          { date: "2026-03-29" },
          { dateTime: "2026-03-29T13:05:00Z" },
          "Ano",
          "Ž",
          0,
        ],
        [],
        ["1", "", null, null, null, "TRUE", null, null],
      ],
    });
    const result = rowsOf(await readSheetContents(file), columns, "cs", t);
    expect(result.errors).toEqual([]);
    expect(result.rowNumbers).toEqual([2, 4]);
    expect(result.rows).toEqual([
      {
        number: "007",
        title: "Řeřicha",
        amount: 1234.56,
        signedOn: "2026-03-29",
        startsAt: "2026-03-29T13:05:00.000Z",
        active: true,
        partner: "Ž",
        count: 0,
      },
      { number: "1", active: true },
    ]);
  });

  it("writes a template whose columns keep what is typed as text, and which holds only the header", async () => {
    const file = await writeXlsx({
      name: "Smlouvy",
      headers: [...headersOf(columns)],
      rows: [],
      textColumns: [0, 6],
    });
    const contents = await readSheetContents(file);
    expect(contents.rows).toEqual([headersOf(columns).slice()]);
    expect(rowsOf(contents, columns, "cs", t).problems).toEqual([{ key: "noRows", names: [] }]);
  });
});

it("refuses a file that is no workbook", async () => {
  await expect(readSheetContents(new Blob(["Číslo;Název\n1;x"]))).rejects.toThrow();
});
