/**
 * The one place that knows how an Excel file is read (the writer of the kit is `xlsx.ts`). It gives the rows of the first sheet as cells, and no type of the library leaves it, so the library can be
 * replaced here alone. Loaded only when a person imports, never with a page.
 */
import readXlsxFile from "read-excel-file/universal-single-thread";

/** What a cell holds. A number is its digits as the file has them, never a binary floating point value; a date is Excel's clock read as UTC; `null` is an empty cell. */
export type SheetCell = string | boolean | Date | { readonly number: string } | null;

export interface SheetContents {
  /** The name of the sheet that was read, the first one. */
  readonly sheet: string;
  /** How many further sheets the file has; they are not read. */
  readonly otherSheets: number;
  /** The rows from row 1 of the sheet, empty ones in the middle included, so `rows[i]` is the sheet's row `i + 1`. */
  readonly rows: readonly (readonly SheetCell[])[];
  /** Cells of a formula that holds no result (an error, or a program that did not calculate it): row and column counted from 0. */
  readonly broken: readonly { readonly row: number; readonly column: number }[];
}

export async function readSheetContents(file: Blob): Promise<SheetContents> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sheets = await readXlsxFile(bytes, { parseNumber: (number: string) => ({ number }) });
  const [first] = sheets;
  return {
    sheet: first?.sheet ?? "",
    otherSheets: Math.max(sheets.length - 1, 0),
    rows: (first?.data ?? []).map((row) => row.map(lineBreaks)),
    broken: await brokenFormulas(bytes),
  };
}

// XML reads a CR LF in a file as one LF (XML 1.0, 2.11) and the library keeps both. Excel for Mac writes CR LF for a line break within a cell.
function lineBreaks<T>(cell: T): T | string {
  return typeof cell === "string" ? cell.replaceAll("\r\n", "\n") : cell;
}

// The library reads a formula's error value, and a formula without a result, as an empty cell. A row would then be imported without what the person sees in it, so the first sheet's XML is looked at once more.
async function brokenFormulas(bytes: Uint8Array): Promise<SheetContents["broken"]> {
  const entries = directoryOf(bytes);
  const text = async (path: string): Promise<string> => {
    const entry = entries.get(path);
    return entry === undefined ? "" : contentOf(bytes, entry);
  };
  const relation = /<(?:[\w-]+:)?sheet\s[^>]*?\br:id="([^"]*)"/.exec(await text("xl/workbook.xml"))?.[1];
  const targets = [
    ...(await text("xl/_rels/workbook.xml.rels")).matchAll(/<(?:[\w-]+:)?Relationship\s[^>]*>/g),
  ].map(([tag]) => tag);
  const tag = targets.find((t) => /\bId="([^"]*)"/.exec(t)?.[1] === relation);
  const target = /\bTarget="([^"]*)"/.exec(tag ?? "")?.[1] ?? "worksheets/sheet1.xml";
  const sheet = await text(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  const broken: { row: number; column: number }[] = [];
  const cells = /<(?:[\w-]+:)?c\s([^>]*?)(?<!\/)>([\s\S]*?)<\/(?:[\w-]+:)?c>/g;
  for (const [, attributes = "", inner = ""] of sheet.matchAll(cells)) {
    const failed = /\bt="e"/.test(attributes);
    const formula = /<(?:[\w-]+:)?f[\s/>]/.test(inner);
    // An empty text is a result (`=""`); any other kind of formula needs a value.
    const value = /\bt="str"/.test(attributes) ? /<(?:[\w-]+:)?v[\s/>]/ : /<(?:[\w-]+:)?v(?:\s[^>]*)?>[^<]/;
    if (!failed && !(formula && !value.test(inner))) {
      continue;
    }
    const address = /\br="([A-Z]+)(\d+)"/.exec(attributes);
    if (address !== null) {
      const column = Array.from(address[1] ?? "").reduce(
        (n, letter) => n * 26 + letter.charCodeAt(0) - 64,
        0,
      );
      broken.push({ row: Number(address[2]) - 1, column: column - 1 });
    }
  }
  return broken;
}

interface Entry {
  readonly method: number;
  readonly offset: number;
  readonly size: number;
}

// The directory of a ZIP, which the library has already accepted: where each file of it is.
function directoryOf(bytes: Uint8Array): ReadonlyMap<string, Entry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = new Map<string, Entry>();
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) {
    end -= 1;
  }
  if (end < 0) {
    return entries;
  }
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0 && at + 46 <= bytes.length; left -= 1) {
    const name = view.getUint16(at + 28, true);
    entries.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)), {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true),
    });
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

async function contentOf(bytes: Uint8Array, entry: Entry): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The header of a file has its own lengths of the name and the extra field.
  const start =
    entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  const packed = bytes.slice(start, start + entry.size);
  if (entry.method === 0) {
    return new TextDecoder().decode(packed);
  }
  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  void writer.write(packed);
  void writer.close();
  return new Response(stream.readable).text();
}
