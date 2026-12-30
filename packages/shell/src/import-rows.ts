/**
 * The rows of a sheet as the rows of the import operation: the headers matched with the columns of the description, each cell converted to the type of its property. It reads no file and calls
 * nothing; loaded only when a person imports.
 */
import type { ImportColumn } from "./import-types.ts";
import { jsonOrNull, jsonProblem } from "./json-field.ts";
import type { MessageValues } from "./translator.ts";
import type { SheetCell, SheetContents } from "./xlsx-read.ts";

type Translate = (key: string, values?: MessageValues) => string;

/** What makes a file unusable as a whole: nothing is sent. */
export interface FileProblem {
  readonly key:
    "noHeader" | "noRows" | "unknownColumns" | "repeatedColumns" | "missingColumns" | "noHeaderText";
  /** The headers or the column letters the message names. */
  readonly names: readonly string[];
}

/** One thing wrong in one cell or row, with the row of the sheet. */
export interface SheetError {
  readonly row: number;
  readonly column: string;
  /** What the cell holds, as it was typed, shortened; empty for an empty cell and where no one cell is wrong. */
  readonly value: string;
  readonly message: string;
}

export interface SheetRows {
  readonly problems: readonly FileProblem[];
  /** The headers of columns the description has and the file has not (none of them required). */
  readonly missing: readonly string[];
  /** The header of each column of the description (`headersOf`). */
  readonly headers: readonly string[];
  readonly rows: readonly Readonly<Record<string, unknown>>[];
  /** The sheet row of each of `rows`, counted from 1. */
  readonly rowNumbers: readonly number[];
  /** For each of `rows`, what its cells hold as text, by the column's `name`. Only the columns of the description are here, so nothing a template leaves out (a secret) can be shown. */
  readonly typed: readonly Readonly<Record<string, string>>[];
  /** What the cells themselves say is wrong; these rows are checked too, so that one round names every error. */
  readonly errors: readonly SheetError[];
}

/** The header of each column in the file: its label, with the property where two columns have the same one. */
export function headersOf(columns: readonly ImportColumn[]): readonly string[] {
  return columns.map((column) =>
    columns.some((other) => other !== column && keyOf(other.label) === keyOf(column.label))
      ? `${column.label} (${column.textName ?? column.name})`
      : column.label,
  );
}

const keyOf = (text: string): string => text.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

const letters = (index: number): string => {
  let name = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  }
  return name;
};

const isEmpty = (cell: SheetCell | undefined): boolean =>
  cell === undefined || cell === null || (typeof cell === "string" && cell.trim() === "");

export function rowsOf(
  contents: SheetContents,
  columns: readonly ImportColumn[],
  culture: string,
  t: Translate,
): SheetRows {
  const failed = (problem: FileProblem): SheetRows => ({
    problems: [problem],
    missing: [],
    headers: [],
    rows: [],
    rowNumbers: [],
    typed: [],
    errors: [],
  });
  const headerAt = contents.rows.findIndex((row) => row.some((cell) => !isEmpty(cell)));
  const headerRow = contents.rows[headerAt];
  if (headerRow === undefined) {
    return failed({ key: "noHeader", names: [] });
  }
  const body = contents.rows
    .map((cells, index) => ({ cells, index }))
    .slice(headerAt + 1)
    .filter(
      ({ cells, index }) =>
        cells.some((cell) => !isEmpty(cell)) || contents.broken.some((cell) => cell.row === index),
    );
  const width = Math.max(headerRow.length, ...body.map(({ cells }) => cells.length));
  const headers = headersOf(columns);
  const byHeader = new Map(headers.map((header, index) => [keyOf(header), columns[index]]));
  const found = new Map<number, ImportColumn>();
  const unknown: string[] = [];
  const repeated: string[] = [];
  const nameless: string[] = [];
  for (let at = 0; at < width; at += 1) {
    const cell = headerRow[at];
    if (isEmpty(cell)) {
      if (body.some(({ cells }) => !isEmpty(cells[at]))) {
        nameless.push(letters(at));
      }
      continue;
    }
    const text = typeof cell === "object" && cell !== null && "number" in cell ? cell.number : String(cell);
    const column = byHeader.get(keyOf(text));
    if (column === undefined) {
      unknown.push(text.trim());
    } else if ([...found.values()].includes(column)) {
      repeated.push(text.trim());
    } else {
      found.set(at, column);
    }
  }
  const used = new Set(found.values());
  const missingRequired = headers.filter((_, i) => columns[i]?.required === true && !used.has(columns[i]));
  const problems: FileProblem[] = [];
  const add = (key: FileProblem["key"], names: readonly string[]): void => {
    if (names.length > 0) {
      problems.push({ key, names });
    }
  };
  add("unknownColumns", unknown);
  add("repeatedColumns", repeated);
  add("noHeaderText", nameless);
  add("missingColumns", missingRequired);
  if (body.length === 0 && problems.length === 0) {
    problems.push({ key: "noRows", names: [] });
  }
  const rows: Record<string, unknown>[] = [];
  const rowNumbers: number[] = [];
  const typed: Record<string, string>[] = [];
  const errors: SheetError[] = [];
  const read = converter(culture, t);
  for (const { cells, index } of problems.length === 0 ? body : []) {
    const row: Record<string, unknown> = {};
    const shown: Record<string, string> = {};
    for (const [at, column] of found) {
      const header = headers[columns.indexOf(column)] ?? column.label;
      if (contents.broken.some((cell) => cell.row === index && cell.column === at)) {
        errors.push({ row: index + 1, column: header, value: "", message: t("shell.import.cell.formula") });
        continue;
      }
      const cell = cells[at];
      if (cell === undefined || cell === null || isEmpty(cell)) {
        continue;
      }
      const value = cellText(cell, culture);
      shown[column.name] = value;
      const result = read(cell, column);
      if ("error" in result) {
        errors.push({ row: index + 1, column: header, value, message: result.error });
      } else {
        row[column.textName ?? column.name] = result.value;
      }
    }
    rows.push(row);
    rowNumbers.push(index + 1);
    typed.push(shown);
  }
  return {
    problems,
    missing: headers.filter((_, i) => columns[i] !== undefined && !used.has(columns[i])),
    headers,
    rows,
    rowNumbers,
    typed,
    errors,
  };
}

// The longest value an error shows; more would push the message out of sight.
const longestValue = 60;

/** A cell as a person reads it in the sheet: text as typed, a number with the decimal mark of their language, a date as `2026-03-04`, a long one cut. */
function cellText(cell: Exclude<SheetCell, null>, culture: string): string {
  let text: string;
  if (cell instanceof Date) {
    const parts = partsOf(cell);
    const time = parts.hour + parts.minute + parts.second;
    text = time === 0 ? day(parts) : `${day(parts)} ${two(parts.hour)}:${two(parts.minute)}`;
  } else if (typeof cell === "object") {
    const mark = new Intl.NumberFormat(culture).formatToParts(1.5).find((part) => part.type === "decimal");
    text = decimalText(cell.number).replace(".", mark?.value ?? ".");
  } else {
    text = typeof cell === "boolean" ? (cell ? "TRUE" : "FALSE") : cell;
  }
  // By characters, not by halves of one.
  const characters = Array.from(text.replace(/\s+/g, " ").trim());
  return characters.length > longestValue
    ? `${characters.slice(0, longestValue - 1).join("")}…`
    : characters.join("");
}

type Converted = { readonly value: unknown } | { readonly error: string };

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The digits of a number cell as plain decimal text. Excel writes the binary value it holds with up to 17 digits (`0.30000000000000004`); where 15 digits say the same value, those are what
 * the person sees. Digits that 15 cannot say (a long account number) stay as they are.
 */
export function decimalText(raw: string): string {
  const text = raw.trim();
  const digits = text
    .replace(/[eE].*$/, "")
    .replace(/^[+-]?[0.]*/, "")
    .replace(".", "");
  if (digits.length > 15) {
    const number = Number(text);
    const short = Number(number.toPrecision(15));
    if (Math.abs(short - number) <= Math.abs(number) * Number.EPSILON * 2) {
      return plainText(String(short));
    }
  }
  return plainText(text);
}

/** A number written without an exponent and without zeros that say nothing; every digit of it stays. */
function plainText(text: string): string {
  const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (match === null) {
    return text;
  }
  const [, sign = "", whole = "", fraction = "", exponent = "0"] = match;
  const all = whole + fraction;
  const point = whole.length + Number(exponent);
  const before = point <= 0 ? "0" : all.slice(0, point).padEnd(point, "0");
  const after = (point <= 0 ? "0".repeat(-point) + all : all.slice(point)).replace(/0+$/, "");
  const plain = before.replace(/^0+(?=\d)/, "") + (after === "" ? "" : `.${after}`);
  return sign === "-" && /[1-9]/.test(plain) ? `-${plain}` : plain;
}

/** The value of a number for the request: a JSON number where it holds every digit, else the digits as text, which both backends read without rounding. */
function jsonNumber(text: string): number | string {
  const number = Number(text);
  return plainText(String(number)) === text ? number : text;
}

/** A number that a person typed as text, read in their language; undefined when it is none, or could be read two ways. */
export function typedNumber(raw: string, culture: string): string | undefined {
  const parts = new Intl.NumberFormat(culture).formatToParts(-1234567.5);
  const decimal = parts.find((part) => part.type === "decimal")?.value ?? ".";
  const group = (parts.find((part) => part.type === "group")?.value ?? "").trim();
  const text = raw.trim().replace(/\s/g, "").replace(/^−/, "-");
  const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const d = escape(decimal);
  const whole = group === "" ? "\\d+" : `(?:\\d{1,3}(?:${escape(group)}\\d{3})+|\\d+)`;
  if (new RegExp(`^[+-]?${whole}(?:${d}\\d+)?$`).test(text)) {
    return plainText((group === "" ? text : text.split(group).join("")).replace(decimal, "."));
  }
  // A dot where the language writes a comma and groups with spaces: `12.5` can only mean one number, `1.234` could be two.
  if (group === "" && decimal === "," && /^[+-]?\d+\.(?:\d{1,2}|\d{4,})$/.test(text)) {
    return plainText(text);
  }
  return undefined;
}

interface DateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

const real = ({ year, month, day, hour, minute, second }: DateParts): boolean => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    year >= 1000 &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    hour < 24 &&
    minute < 60 &&
    second < 60
  );
};

/** A date, or a date and time, that a person typed: `2026-03-04`, or in the order of their language with a year of four digits. Undefined when it is none or could be read two ways. */
export function typedDate(raw: string, culture: string): DateParts | undefined {
  const text = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
  let parts: DateParts | undefined;
  if (iso !== null) {
    const [, year, month, day, hour = "0", minute = "0", second = "0"] = iso;
    parts = {
      year: Number(year),
      month: Number(month),
      day: Number(day),
      hour: Number(hour),
      minute: Number(minute),
      second: Number(second),
    };
  } else {
    const time = /[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text);
    const date = (time === null ? text : text.slice(0, time.index))
      .replace(/[年月]/g, "/")
      .replace(/[日.]$/, "");
    const numbers = /^(\d{1,4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,4})$/.exec(date)?.slice(1);
    if (numbers === undefined) {
      return undefined;
    }
    const order = new Intl.DateTimeFormat(culture, {
      day: "numeric",
      month: "numeric",
      year: "numeric",
      calendar: "gregory",
      timeZone: "UTC",
    })
      .formatToParts(new Date(Date.UTC(2001, 10, 22)))
      .map((part) => part.type)
      .filter((type) => type === "day" || type === "month" || type === "year");
    const at = (type: "day" | "month" | "year"): string => numbers[order.indexOf(type)] ?? "";
    const [year, month, day] = [at("year"), Number(at("month")), Number(at("day"))];
    // English is written month first in one country and day first in others.
    const ambiguous = culture.split("-")[0] === "en" && month <= 12 && day <= 12 && month !== day;
    if (year.length !== 4 || ambiguous) {
      return undefined;
    }
    parts = {
      year: Number(year),
      month,
      day,
      hour: Number(time?.[1] ?? 0),
      minute: Number(time?.[2] ?? 0),
      second: Number(time?.[3] ?? 0),
    };
  }
  return real(parts) ? parts : undefined;
}

const two = (value: number): string => String(value).padStart(2, "0");
const day = (parts: DateParts): string => `${String(parts.year)}-${two(parts.month)}-${two(parts.day)}`;

// Excel's clock has no time zone: it is the person's own, as in the export.
const moment = (parts: DateParts): string =>
  new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second).toISOString();

const partsOf = (date: Date): DateParts => {
  // To the second: Excel keeps a time as a fraction of a day.
  const rounded = new Date(Math.round(date.getTime() / 1000) * 1000);
  return {
    year: rounded.getUTCFullYear(),
    month: rounded.getUTCMonth() + 1,
    day: rounded.getUTCDate(),
    hour: rounded.getUTCHours(),
    minute: rounded.getUTCMinutes(),
    second: rounded.getUTCSeconds(),
  };
};

/** How each kind of value is written in the language of the screens: what a refusal gives as its example, and what the readers above take. */
export function typedExamples(culture: string): Record<"integer" | "decimal" | "date" | "datetime", string> {
  const number = (value: number, digits: number): string =>
    new Intl.NumberFormat(culture, { minimumFractionDigits: digits }).format(value);
  // The 25th, which no order of day and month reads as anything else.
  const date = new Intl.DateTimeFormat(culture, {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    calendar: "gregory",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2026, 2, 25)));
  return { integer: number(1200, 0), decimal: number(1234.5, 2), date, datetime: `${date} 14:30` };
}

function converter(
  culture: string,
  t: Translate,
): (cell: Exclude<SheetCell, null>, column: ImportColumn) => Converted {
  const yes = [keyOf(t("shell.import.yes")), "true"];
  const no = [keyOf(t("shell.import.no")), "false"];
  const wrong = (key: string, values?: MessageValues): Converted => ({
    error: t(`shell.import.cell.${key}`, values),
  });
  const examples = typedExamples(culture);
  return (cell, column) => {
    const typed = typeof cell === "string" ? cell.trim() : undefined;
    const digits = typeof cell === "object" && "number" in cell ? decimalText(cell.number) : undefined;
    const date = cell instanceof Date ? cell : undefined;
    // What a cell says as text, for a column of text, of a code or of a name.
    const text = typed ?? digits ?? (typeof cell === "boolean" ? (cell ? "TRUE" : "FALSE") : undefined);
    if (column.options !== undefined) {
      const option =
        column.options.find((o) => o.value === text) ??
        column.options.find((o) => keyOf(o.label) === keyOf(text ?? "")) ??
        column.options.find((o) => keyOf(o.value) === keyOf(text ?? ""));
      return option === undefined
        ? wrong("option", { options: column.options.map((o) => o.label).join(", ") })
        : { value: option.value };
    }
    // A linked record by its name, whatever the type of the id is.
    if (column.textName !== undefined || column.type === "string") {
      return text === undefined ? wrong("dateAsText") : { value: text };
    }
    switch (column.type) {
      case "json": {
        if (typed === undefined) {
          return wrong("json");
        }
        // The rules of the form; how long the value may be is not in the description of the import, so the server says that.
        const problem = jsonProblem(typed, undefined, t);
        return problem === undefined ? { value: jsonOrNull(typed) } : { error: problem };
      }
      case "guid":
        return typed !== undefined && guid.test(typed) ? { value: typed } : wrong("guid");
      case "bool": {
        if (typeof cell === "boolean") {
          return { value: cell };
        }
        const word = keyOf(typed ?? "");
        return yes.includes(word)
          ? { value: true }
          : no.includes(word)
            ? { value: false }
            : wrong("bool", { yes: t("shell.import.yes"), no: t("shell.import.no") });
      }
      case "int":
      case "long": {
        const number = digits ?? (typed === undefined ? undefined : typedNumber(typed, culture));
        return number !== undefined && /^-?\d+$/.test(number)
          ? { value: jsonNumber(number) }
          : wrong("integer", { example: examples.integer });
      }
      case "decimal": {
        const number = digits ?? (typed === undefined ? undefined : typedNumber(typed, culture));
        return number !== undefined && /^-?\d+(\.\d+)?$/.test(number)
          ? { value: jsonNumber(number) }
          : wrong("decimal", { example: examples.decimal });
      }
      case "date": {
        const parts = date === undefined ? typedDate(typed ?? "", culture) : partsOf(date);
        // A time would be cut off without a word.
        return parts !== undefined && parts.hour + parts.minute + parts.second === 0
          ? { value: day(parts) }
          : wrong("date", { example: examples.date });
      }
      case "datetime": {
        // A time with its own zone is the one moment it says.
        if (typed !== undefined && /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/.test(typed)) {
          return Number.isNaN(Date.parse(typed))
            ? wrong("datetime", { example: examples.datetime })
            : { value: typed };
        }
        const parts = date === undefined ? typedDate(typed ?? "", culture) : partsOf(date);
        return parts === undefined
          ? wrong("datetime", { example: examples.datetime })
          : { value: moment(parts) };
      }
    }
  };
}
