import { describe, expect, it } from "vitest";
import { decimalText, headersOf, rowsOf, typedDate, typedExamples, typedNumber } from "./import-rows.ts";
import type { ImportColumn } from "./import-types.ts";
import type { SheetCell, SheetContents } from "./xlsx-read.ts";

const t = (key: string): string =>
  ({ "shell.import.yes": "Ja", "shell.import.no": "Nein" })[key] ?? key.replace("shell.import.cell.", "");

const columns: readonly ImportColumn[] = [
  { name: "code", label: "Code", type: "string", required: true },
  { name: "amount", label: "Amount", type: "decimal" },
  { name: "big", label: "Big", type: "long" },
  { name: "count", label: "Count", type: "int" },
  { name: "active", label: "Active", type: "bool" },
  { name: "day", label: "Day", type: "date" },
  { name: "at", label: "At", type: "datetime" },
  { name: "id", label: "Id", type: "guid" },
  {
    name: "state",
    label: "State",
    type: "string",
    options: [
      { value: "open", label: "Offen" },
      { value: "done", label: "Fertig" },
    ],
  },
  { name: "partnerId", label: "Partner", type: "int", textName: "partner" },
  { name: "data", label: "Data", type: "json" },
];

const number = (digits: string): SheetCell => ({ number: digits });
const sheet = (...rows: SheetCell[][]): SheetContents => ({ sheet: "A", otherSheets: 0, rows, broken: [] });
const one = (column: string, cell: SheetCell, culture = "de") => {
  const result = rowsOf(sheet(["Code", column], ["x", cell]), columns, culture, t);
  return result.errors[0]?.message ?? result.rows[0];
};

describe("a cell of a JSON column", () => {
  it("is the JSON text of an object", () => {
    expect(one("Data", ' {"a": 1} ')).toEqual({ code: "x", data: { a: 1 } });
    expect(one("Data", "[1]")).toBe("shell.validation.jsonObject");
    expect(one("Data", "not json")).toBe("shell.validation.json");
    expect(one("Data", '{"a":"\\u0000"}')).toBe("shell.validation.jsonCharacter");
    expect(one("Data", `${'{"a":'.repeat(33)}1${"}".repeat(33)}`)).toBe("shell.validation.jsonDepth");
    expect(one("Data", number("1"))).toBe("json");
  });
});

describe("the headers", () => {
  const read = (...header: SheetCell[]) => rowsOf(sheet(header, ["a", "b", "c"]), columns, "en", t).problems;

  it("are trimmed and compared without case", () => {
    expect(rowsOf(sheet(["  CODE ", "amount"], ["a", number("1")]), columns, "en", t).rows).toEqual([
      { code: "a", amount: 1 },
    ]);
  });
  it("say which columns are unknown, repeated, missing or nameless", () => {
    expect(read("Code", "Colour", "Code")).toEqual([
      { key: "unknownColumns", names: ["Colour"] },
      { key: "repeatedColumns", names: ["Code"] },
    ]);
    expect(read("Amount", null, "Count")).toEqual([
      { key: "noHeaderText", names: ["B"] },
      { key: "missingColumns", names: ["Code"] },
    ]);
  });
  it("tell an empty sheet and a sheet with no rows", () => {
    expect(rowsOf(sheet(), columns, "en", t).problems).toEqual([{ key: "noHeader", names: [] }]);
    expect(rowsOf(sheet(["Code"], ["  "]), columns, "en", t).problems).toEqual([
      { key: "noRows", names: [] },
    ]);
  });
  it("name the property where two columns have the same label", () => {
    expect(
      headersOf([
        { name: "a", label: "Name", type: "string" },
        { name: "b", label: "name", type: "string" },
      ]),
    ).toEqual(["Name (a)", "name (b)"]);
  });
});

describe("a cell", () => {
  it("that is empty is left out", () => {
    expect(one("Amount", null)).toEqual({ code: "x" });
    expect(one("Amount", "   ")).toEqual({ code: "x" });
  });
  it("of a number column that was typed as text is read in the person's language", () => {
    expect(one("Amount", "1.234,5")).toEqual({ code: "x", amount: 1234.5 });
    expect(one("Amount", "1,234.5", "en")).toEqual({ code: "x", amount: 1234.5 });
    expect(one("Amount", "12.5", "cs")).toEqual({ code: "x", amount: 12.5 });
    expect(one("Amount", "12.5")).toBe("decimal");
    expect(one("Amount", "1 234,5", "cs")).toEqual({ code: "x", amount: 1234.5 });
    expect(one("Amount", "1.234", "cs")).toBe("decimal");
    expect(one("Amount", "1,23,4", "en")).toBe("decimal");
    expect(one("Count", "1,5")).toBe("integer");
  });
  it("keeps every digit: what a number cannot hold goes as text", () => {
    expect(one("Amount", "12345678901234567,89")).toEqual({ code: "x", amount: "12345678901234567.89" });
    expect(one("Big", "9007199254740993")).toEqual({ code: "x", big: "9007199254740993" });
    expect(one("Amount", number("2.9999999999999999E-2"))).toEqual({ code: "x", amount: 0.03 });
  });
  it("of a text column keeps its zeros, and a number there is its digits", () => {
    expect(rowsOf(sheet(["Code"], ["00420"], [number("420")], [true]), columns, "en", t).rows).toEqual([
      { code: "00420" },
      { code: "420" },
      { code: "TRUE" },
    ]);
  });
  it("of yes and no takes the words of the language, TRUE, FALSE and a boolean", () => {
    for (const cell of ["ja", "TRUE", true] as const) {
      expect(one("Active", cell)).toEqual({ code: "x", active: true });
    }
    expect(one("Active", "Nein")).toEqual({ code: "x", active: false });
    expect(one("Active", number("1"))).toBe("bool");
  });
  it("of a date is the day written, in any time zone", () => {
    expect(one("Day", new Date("2026-03-29T00:00:00Z"))).toEqual({ code: "x", day: "2026-03-29" });
    expect(one("Day", "29. 3. 2026")).toEqual({ code: "x", day: "2026-03-29" });
    expect(one("Day", "3/29/2026", "en")).toEqual({ code: "x", day: "2026-03-29" });
    expect(one("Day", "2026/3/29", "ja")).toEqual({ code: "x", day: "2026-03-29" });
    expect(one("Day", "3/4/2026", "en")).toBe("date");
    expect(one("Day", "29.3.26")).toBe("date");
    expect(one("Day", "30.2.2026")).toBe("date");
    expect(one("Day", new Date("2026-03-29T12:00:00Z"))).toBe("date");
    expect(one("Day", number("46110"))).toBe("date");
  });
  it("of a date and time is the person's own clock", () => {
    const at = new Date(2026, 2, 4, 15, 30).toISOString();
    expect(one("At", new Date("2026-03-04T15:30:00Z"))).toEqual({ code: "x", at });
    expect(one("At", "4.3.2026 15:30")).toEqual({ code: "x", at });
    expect(one("At", "2026-03-04T15:30:00+02:00")).toEqual({ code: "x", at: "2026-03-04T15:30:00+02:00" });
  });
  it("of a fixed list is its label or its code", () => {
    expect(one("State", "fertig")).toEqual({ code: "x", state: "done" });
    expect(one("State", "open")).toEqual({ code: "x", state: "open" });
    expect(one("State", "later")).toBe("option");
  });
  it("of a linked record is its name, under the property of the name", () => {
    expect(one("Partner", " Acme ")).toEqual({ code: "x", partner: "Acme" });
  });
  it("of an identifier must be one", () => {
    expect(one("Id", "nope")).toBe("guid");
  });
});

it("turns digits into plain decimal text", () => {
  expect(decimalText("0.30000000000000004")).toBe("0.3");
  expect(decimalText("1E+21")).toBe("1000000000000000000000");
  expect(decimalText("-1.5e-3")).toBe("-0.0015");
  expect(decimalText("007.500")).toBe("7.5");
  expect(decimalText("12345678901234567890")).toBe("12345678901234567890");
  expect(typedNumber("-1.234,50", "de")).toBe("-1234.5");
  expect(typedDate("not a date", "de")).toBeUndefined();
});

it("keeps what each cell holds as the person typed it, cut when long and empty when empty", () => {
  const long = "č".repeat(80);
  const result = rowsOf(
    sheet(
      ["Code", "Amount", "Day", "Count"],
      [long, number("0.30000000000000004"), new Date("2026-03-04T00:00:00Z"), "1,5"],
      ["a", null, null, null],
    ),
    columns,
    "de",
    t,
  );
  expect(result.typed).toEqual([
    { code: `${"č".repeat(59)}…`, amount: "0,3", day: "2026-03-04", count: "1,5" },
    { code: "a" },
  ]);
  expect(result.errors).toEqual([{ row: 2, column: "Count", value: "1,5", message: "integer" }]);
});

describe("the examples of a refusal", () => {
  it("are themselves read, in every language of the kit", () => {
    for (const culture of ["en", "cs", "de", "es", "fr", "it", "ja", "nl", "pl", "pt-BR", "sk", "zh-Hans"]) {
      const examples = typedExamples(culture);
      expect(typedNumber(examples.integer, culture), `${culture} ${examples.integer}`).toBe("1200");
      expect(typedNumber(examples.decimal, culture), `${culture} ${examples.decimal}`).toBe("1234.5");
      expect(typedDate(examples.date, culture), `${culture} ${examples.date}`).toMatchObject({
        year: 2026,
        month: 3,
        day: 25,
      });
      expect(typedDate(examples.datetime, culture), `${culture} ${examples.datetime}`).toMatchObject({
        hour: 14,
        minute: 30,
      });
    }
  });
});
