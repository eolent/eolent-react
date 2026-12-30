/**
 * A writer of one-sheet Excel files (hub strategy: "take any list to Excel", step E1). An `.xlsx` is a ZIP of a few XML files; a list needs one sheet, a header row and five kinds of value, so it is
 * written here without a library: the platform compresses (`CompressionStream`), and the ZIP around it is a few headers. Loaded only when a person exports, never with a page.
 */
import type { GridValue } from "@eolent/ui";

/**
 * A value of a cell. A string is always text, also when it looks like a formula. A moment is written in the reader's time zone, because Excel has none. A value that is not a date is written as the text
 * it is.
 */
export type ExportValue = GridValue;

/** What the file holds: the texts are already localized. */
export interface ExportSheet {
  /** The name of the sheet; what Excel does not allow in one is left out. */
  readonly name: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly ExportValue[])[];
  /** Columns, counted from 0, that are formatted as text, so that what a person types into them stays as typed (a code with leading zeros). */
  readonly textColumns?: readonly number[];
}

/** The media type of an `.xlsx` file. */
export const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// Excel's own limits: a longer text makes it offer to repair the file.
const maxText = 32_767;
const maxSheetName = 31;
// Excel keeps 15 digits. A longer whole number (an account, a card) would become another one, so it is written as text; a decimal only loses what is past its 15th digit, and stays a number that can be added.
const maxSafe = 999_999_999_999_999;

// The cell formats of styles.xml below, by position.
const styles = { header: 1, date: 2, dateTime: 3, text: 4 } as const;

// What XML 1.0 cannot hold (control characters, half a surrogate pair), and what its syntax needs escaped.
const illegal =
  // eslint-disable-next-line no-control-regex -- the control characters are what is removed
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const entities: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const xml = (text: string): string =>
  text.replace(illegal, "").replace(/[&<>"]/g, (character) => entities[character] ?? character);

// Excel reads `_x0041_` in a text as the character with that code, so an underscore that starts such a sequence is written as its own code.
const cellText = (text: string): string =>
  xml(text.length > maxText ? `${text.slice(0, maxText - 1)}…` : text).replace(
    /_(?=x[0-9A-Fa-f]{4}_)/g,
    "_x005F_",
  );

/** The letters of a column: 0 is A, 26 is AA. */
function columnName(index: number): string {
  let name = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  }
  return name;
}

const day = 86_400_000;
// Days from Excel's day 0 to 1970-01-01. Excel believes that 1900 had a 29 February, so the numbers are right from 1900-03-01 (day 61) on.
const epoch = 25_569;
const firstDay = 61;

/** Excel's number of a date or a moment; undefined when it is none, or before the days Excel counts right. */
function serialOf(value: { readonly date: string } | { readonly dateTime: string }): number | undefined {
  let time: number;
  if ("date" in value) {
    time = /^\d{4}-\d{2}-\d{2}$/.test(value.date) ? Date.parse(`${value.date}T00:00:00Z`) : Number.NaN;
    // Some engines read 30 February as 2 March.
    if (!Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) !== value.date) {
      time = Number.NaN;
    }
  } else {
    const moment = new Date(value.dateTime);
    // The clock the reader sees, as if it were UTC; whole seconds, which is what the format shows.
    time = Date.UTC(
      moment.getFullYear(),
      moment.getMonth(),
      moment.getDate(),
      moment.getHours(),
      moment.getMinutes(),
      moment.getSeconds(),
    );
  }
  const serial = time / day + epoch;
  return Number.isNaN(serial) || serial < firstDay ? undefined : serial;
}

const textCell = (reference: string, text: string, style = ""): string =>
  text === ""
    ? ""
    : `<c r="${reference}"${style} t="inlineStr"><is><t xml:space="preserve">${cellText(text)}</t></is></c>`;

function cell(reference: string, value: ExportValue): string {
  switch (typeof value) {
    case "string":
      return textCell(reference, value);
    case "number":
      return Number.isFinite(value) && Math.abs(value) <= maxSafe
        ? `<c r="${reference}"><v>${String(value)}</v></c>`
        : textCell(reference, String(value));
    case "boolean":
      return `<c r="${reference}" t="b"><v>${value ? "1" : "0"}</v></c>`;
    case "object": {
      if (value === null) {
        return "";
      }
      const serial = serialOf(value);
      return serial === undefined
        ? textCell(reference, "date" in value ? value.date : value.dateTime)
        : `<c r="${reference}" s="${String("date" in value ? styles.date : styles.dateTime)}"><v>${String(serial)}</v></c>`;
    }
    default:
      return "";
  }
}

/** The room a value needs, in characters. */
function widthOf(value: ExportValue): number {
  if (typeof value === "object" && value !== null) {
    return "date" in value ? 11 : 17;
  }
  return value === null || value === undefined ? 0 : String(value).length;
}

const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageTypes = "http://schemas.openxmlformats.org/package/2006";

function sheetXml({ headers, rows, textColumns = [] }: ExportSheet): string {
  const widths = headers.map((header, column) => {
    // The filter's arrow stands beside the header.
    const longest = rows.reduce((room, row) => Math.max(room, widthOf(row[column])), header.length + 3);
    return Math.min(Math.max(longest + 1, 8), 60);
  });
  const names = headers.map((_, column) => columnName(column));
  const line = (number: number, cells: string): string => `<row r="${String(number)}">${cells}</row>`;
  const last = `${names.at(-1) ?? "A"}${String(rows.length + 1)}`;
  return [
    head,
    `<worksheet xmlns="${main}"><dimension ref="A1:${last}"/>`,
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>',
    `<cols>${widths.map((width, column) => `<col min="${String(column + 1)}" max="${String(column + 1)}" width="${String(width)}" customWidth="1"${textColumns.includes(column) ? ` style="${String(styles.text)}"` : ""}/>`).join("")}</cols>`,
    "<sheetData>",
    line(
      1,
      headers
        .map((text, column) => textCell(`${names[column] ?? ""}1`, text, ` s="${String(styles.header)}"`))
        .join(""),
    ),
    ...rows.map((row, index) =>
      line(index + 2, names.map((name, column) => cell(`${name}${String(index + 2)}`, row[column])).join("")),
    ),
    `</sheetData><autoFilter ref="A1:${last}"/></worksheet>`,
  ].join("");
}

/** A name Excel accepts for a sheet: none of `[]:*?/\`, no apostrophe at an end, at most 31 characters, not empty and not the reserved "History". */
function sheetName(name: string): string {
  const clean = name
    .replace(illegal, "")
    .replace(/[[\]:*?/\\\r\n\t]/g, " ")
    .slice(0, maxSheetName)
    .replace(/^[' ]+|[' ]+$/g, "");
  return clean === "" || clean.toLowerCase() === "history" ? "Export" : clean;
}

// The family (2, sans serif) is what a viewer without Calibri can go by.
// The text format (49) is added only for a sheet that uses it.
const stylesXml = (textFormat: boolean): string =>
  [
    head,
    `<styleSheet xmlns="${main}">`,
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>',
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>',
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    `<cellXfs count="${textFormat ? "5" : "4"}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>`,
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    // 14 and 22 are Excel's built-in date formats, which it shows in the order the reader's country uses.
    '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
    '<xf numFmtId="22" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
    textFormat ? '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' : "",
    "</cellXfs>",
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  ].join("");

const spreadsheetType = "application/vnd.openxmlformats-officedocument.spreadsheetml";

function partsOf(sheet: ExportSheet): readonly (readonly [path: string, text: string])[] {
  return [
    [
      "[Content_Types].xml",
      `${head}<Types xmlns="${packageTypes}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${spreadsheetType}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${spreadsheetType}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${spreadsheetType}.styles+xml"/></Types>`,
    ],
    [
      "_rels/.rels",
      `${head}<Relationships xmlns="${packageTypes}/relationships"><Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `${head}<workbook xmlns="${main}" xmlns:r="${relationships}"><bookViews><workbookView/></bookViews><sheets><sheet name="${xml(sheetName(sheet.name))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${head}<Relationships xmlns="${packageTypes}/relationships"><Relationship Id="rId1" Type="${relationships}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${relationships}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ["xl/styles.xml", stylesXml((sheet.textColumns ?? []).length > 0)],
    ["xl/worksheets/sheet1.xml", sheetXml(sheet)],
  ];
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) === 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  }
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Little-endian fields of a ZIP header: each is its size in bytes (2 or 4) and its value. */
function fields(...values: readonly (readonly [size: 2 | 4, value: number])[]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(values.reduce((length, [size]) => length + size, 0));
  const view = new DataView(bytes.buffer);
  let offset = 0;
  for (const [size, value] of values) {
    if (size === 2) {
      view.setUint16(offset, value, true);
    } else {
      view.setUint32(offset, value, true);
    }
    offset += size;
  }
  return bytes;
}

/** A ZIP of the parts, deflated. The entries carry no real time (1980-01-01, the first a ZIP can hold), so the same list gives the same file. */
async function zip(parts: readonly (readonly [path: string, text: string])[]): Promise<Blob> {
  const encoder = new TextEncoder();
  const files: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const [path, text] of parts) {
    const name = encoder.encode(path);
    const content = encoder.encode(text);
    const packed = await deflate(content);
    // Version 2.0, no flags, deflate, time, date, checksum, both sizes, the length of the name, no extra field: the same in the file's header and in the directory.
    const common = [
      [2, 20],
      [2, 0],
      [2, 8],
      [2, 0],
      [2, 0x21],
      [4, crc32(content)],
      [4, packed.length],
      [4, content.length],
      [2, name.length],
      [2, 0],
    ] as const;
    const header = fields([4, 0x04034b50], ...common);
    files.push(header, name, packed);
    // Then: no comment, disk 0, no attributes, and where the file's header is.
    const entry = fields([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]);
    directory.push(entry, name);
    offset += header.length + name.length + packed.length;
    directorySize += entry.length + name.length;
  }
  const end = fields(
    [4, 0x06054b50],
    [2, 0],
    [2, 0],
    [2, parts.length],
    [2, parts.length],
    [4, directorySize],
    [4, offset],
    [2, 0],
  );
  return new Blob([...files, ...directory, end], { type: xlsxType });
}

/** The sheet as an `.xlsx` file: a bold, frozen header with Excel's filter, columns as wide as their values, and typed cells. */
export function writeXlsx(sheet: ExportSheet): Promise<Blob> {
  return zip(partsOf(sheet));
}
