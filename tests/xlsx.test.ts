import { crc32, inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { writeXlsx, xlsxType } from "../packages/shell/src/xlsx.ts";
import type { ExportSheet, ExportValue } from "../packages/shell/src/xlsx.ts";

/** Reads the ZIP back through its directory, as Excel does, with Node's own inflate. */
async function unzip(blob: Blob): Promise<ReadonlyMap<string, string>> {
  const bytes = Buffer.from(await blob.arrayBuffer());
  const end = bytes.length - 22;
  expect(bytes.readUInt32LE(end)).toBe(0x06054b50);
  const files = new Map<string, string>();
  let at = bytes.readUInt32LE(end + 16);
  for (let left = bytes.readUInt16LE(end + 10); left > 0; left -= 1) {
    expect(bytes.readUInt32LE(at)).toBe(0x02014b50);
    const packed = bytes.readUInt32LE(at + 20);
    const size = bytes.readUInt32LE(at + 24);
    const nameLength = bytes.readUInt16LE(at + 28);
    const header = bytes.readUInt32LE(at + 42);
    const name = bytes.toString("utf8", at + 46, at + 46 + nameLength);
    expect(bytes.readUInt32LE(header)).toBe(0x04034b50);
    const start = header + 30 + nameLength;
    const content = inflateRawSync(bytes.subarray(start, start + packed));
    expect(content.length).toBe(size);
    files.set(name, content.toString("utf8"));
    at += 46 + nameLength;
  }
  expect(at).toBe(end);
  return files;
}

async function partOf(sheet: Partial<ExportSheet>, path: string): Promise<string> {
  const files = await unzip(await writeXlsx({ name: "List", headers: ["A"], rows: [], ...sheet }));
  return files.get(path) ?? "";
}

/** The one cell of a sheet with one value, as written. */
async function cellOf(value: ExportValue): Promise<string> {
  const sheet = await partOf({ rows: [[value]] }, "xl/worksheets/sheet1.xml");
  return /<row r="2">(.*?)<\/row>/s.exec(sheet)?.[1] ?? "no row";
}

const text = (content: string): string =>
  `<c r="A2" t="inlineStr"><is><t xml:space="preserve">${content}</t></is></c>`;

describe("writeXlsx", () => {
  it("writes the parts of a workbook, with checksums a ZIP reader accepts", async () => {
    const blob = await writeXlsx({ name: "Smlouvy", headers: ["Název"], rows: [["Žluťoučký kůň"]] });
    expect(blob.type).toBe(xlsxType);
    const files = await unzip(blob);
    expect([...files.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/worksheets/sheet1.xml",
    ]);
    expect(files.get("xl/worksheets/sheet1.xml")).toContain("Žluťoučký kůň");
    expect(files.get("xl/workbook.xml")).toContain('name="Smlouvy"');
    // The checksum of the first file, against Node's own.
    const bytes = Buffer.from(await blob.arrayBuffer());
    expect(bytes.readUInt32LE(14)).toBe(crc32(files.get("[Content_Types].xml") ?? ""));
  });

  it("gives the same file for the same list", async () => {
    const sheet = { name: "List", headers: ["A"], rows: [[1]] };
    const [first, second] = await Promise.all([writeXlsx(sheet), writeXlsx(sheet)]);
    expect(Buffer.from(await first.arrayBuffer()).equals(Buffer.from(await second.arrayBuffer()))).toBe(true);
  });

  it("freezes the header, makes it bold and filters every column over every row", async () => {
    const sheet = await partOf(
      {
        headers: ["Name", "State"],
        rows: [
          ["a", "b"],
          ["c", "d"],
        ],
      },
      "xl/worksheets/sheet1.xml",
    );
    expect(sheet).toContain('<c r="B1" s="1" t="inlineStr">');
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('<autoFilter ref="A1:B3"/>');
  });

  it("names the columns after Z", async () => {
    const sheet = await partOf(
      { headers: Array.from({ length: 703 }, (_, index) => `h${String(index)}`) },
      "xl/worksheets/sheet1.xml",
    );
    for (const reference of ["Z1", "AA1", "AZ1", "BA1", "ZZ1", "AAA1"]) {
      expect(sheet).toContain(`<c r="${reference}"`);
    }
    expect(sheet).toContain('<autoFilter ref="A1:AAA1"/>');
  });

  it.each(["=HYPERLINK(1)", "+1", "-1", "@SUM(A1)", "  spaces  ", "001"])(
    "writes %j as text",
    async (value) => {
      expect(await cellOf(value)).toBe(text(value));
    },
  );

  it("escapes markup, drops what XML cannot hold and keeps a text that looks like an escape of Excel", async () => {
    expect(await cellOf('<a b="c">&')).toBe(text("&lt;a b=&quot;c&quot;&gt;&amp;"));
    expect(await cellOf("a\u0000\u000Bb\ud800c")).toBe(text("abc"));
    expect(await cellOf("😀\nx")).toBe(text("😀\nx"));
    expect(await cellOf("_x0041_")).toBe(text("_x005F_x0041_"));
  });

  it("cuts a text at the longest Excel opens, and shows that it did", async () => {
    expect(await cellOf("x".repeat(40_000))).toBe(text(`${"x".repeat(32_766)}…`));
  });

  it("writes numbers and yes or no as such, and a number Excel would change as text", async () => {
    expect(await cellOf(1234.5)).toBe('<c r="A2"><v>1234.5</v></c>');
    expect(await cellOf(-0.000_000_1)).toBe('<c r="A2"><v>-1e-7</v></c>');
    expect(await cellOf(true)).toBe('<c r="A2" t="b"><v>1</v></c>');
    expect(await cellOf(1_234_567_890_123_456)).toBe(text("1234567890123456"));
    expect(await cellOf(0.1 + 0.2)).toBe('<c r="A2"><v>0.30000000000000004</v></c>');
    expect(await cellOf(Number.NaN)).toBe(text("NaN"));
  });

  it("writes a date as a date, whatever the time zone", async () => {
    expect(await cellOf({ date: "2026-12-16" })).toBe('<c r="A2" s="2"><v>46372</v></c>');
    expect(await cellOf({ date: "1900-03-01" })).toBe('<c r="A2" s="2"><v>61</v></c>');
  });

  it("writes a moment as the clock of the reader shows it", async () => {
    const moment = new Date(2026, 11, 16, 18, 0, 0);
    expect(await cellOf({ dateTime: moment.toISOString() })).toBe('<c r="A2" s="3"><v>46372.75</v></c>');
  });

  it("writes a date Excel cannot count, and what is no date, as text", async () => {
    expect(await cellOf({ date: "1899-05-01" })).toBe(text("1899-05-01"));
    expect(await cellOf({ date: "2026-13-45" })).toBe(text("2026-13-45"));
    expect(await cellOf({ date: "2026-02-30" })).toBe(text("2026-02-30"));
    expect(await cellOf({ dateTime: "soon" })).toBe(text("soon"));
  });

  it("leaves an empty value out", async () => {
    for (const value of [null, undefined, ""]) {
      expect(await cellOf(value)).toBe("");
    }
  });

  it("makes a sheet name Excel accepts", async () => {
    const nameOf = async (name: string): Promise<string | undefined> =>
      /<sheet name="(.*?)"/.exec(await partOf({ name }, "xl/workbook.xml"))?.[1];
    expect(await nameOf("In/Out: [2026]?")).toBe("In Out   2026");
    expect(await nameOf("'quoted'")).toBe("quoted");
    expect(await nameOf("x".repeat(40))).toBe("x".repeat(31));
    expect(await nameOf("R&D")).toBe("R&amp;D");
    expect(await nameOf("***")).toBe("Export");
    expect(await nameOf("History")).toBe("Export");
  });
});
