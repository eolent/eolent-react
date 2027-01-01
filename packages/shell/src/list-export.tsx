import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Problem } from "@eolent/api-client";
import { Button, Text } from "@eolent/ui";
import type { GridColumn, GridValue } from "@eolent/ui";
import { useAsk } from "./ask.tsx";
import { problemOf } from "./data.tsx";
import type { Page } from "./data.tsx";
import { useCulture, useT } from "./i18n.tsx";
import { readNames } from "./names.ts";
import type { NamesReader } from "./names.ts";
import { saveFile } from "./save-file.ts";
import { useToast, useToastsShown } from "./toast.tsx";

/** How many rows an export holds unless the list sets its own `exportLimit`. */
export const defaultExportLimit = 10_000;

/** The largest page a list operation answers (spec/api-conventions.md section 5). */
const largestPage = 200;

/** What an export adds to the query of `load`. */
export interface ExportPageQuery {
  readonly limit: number;
  readonly includeTotal?: true;
  readonly cursor?: string;
}

const isDate = /^\d{4}-\d{2}-\d{2}$/;
const isMoment = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** The property a column is named after; a dotted name is a nested one (`actor.id`). */
function propertyOf(row: object, id: string): unknown {
  return id
    .split(".")
    .reduce<unknown>(
      (value, name) =>
        typeof value === "object" && value !== null ? (value as Record<string, unknown>)[name] : undefined,
      row,
    );
}

// A spreadsheet keeps 15 digits of a number.
const exact = 1e15;

/**
 * A whole number of up to 64 bits for the file of a list, which the API may send as a string of its digits: a number while a spreadsheet keeps every digit, so that it sorts and adds, else the digits as text. Nothing for an empty value.
 */
export function wholeNumberCell(value: unknown): number | string | undefined {
  if (typeof value === "number") return Math.abs(value) < exact ? value : String(value);
  if (typeof value !== "string" || value === "") return undefined;
  return /^-?\d+$/.test(value) && Math.abs(Number(value)) < exact ? Number(value) : value;
}

/**
 * What a column's cell holds in the file. A column that says so (`value`) decides. Otherwise a date, a number or a yes/no is the property itself, so that Excel can sort and add it; then the text the cell shows, when it is plain text (a
 * status in the reader's words); then the property as text.
 */
export function exportValueOf<T extends object>(column: GridColumn<T>, row: T): GridValue {
  if (column.value !== undefined) {
    return column.value(row);
  }
  const property = propertyOf(row, column.id);
  if (typeof property === "number" || typeof property === "boolean") {
    return property;
  }
  if (typeof property === "string" && isDate.test(property)) {
    return { date: property };
  }
  if (typeof property === "string" && isMoment.test(property)) {
    return { dateTime: property };
  }
  let shown: ReactNode;
  try {
    shown = column.cell(row);
  } catch {
    // A cell that can only be drawn inside the grid (it calls a hook) has no text to take.
    shown = undefined;
  }
  if (typeof shown === "string" || typeof shown === "number") {
    return shown;
  }
  return typeof property === "string" ? property : undefined;
}

/** `Contracts 2026-12-16.xlsx`: the title of the list, without what a file name cannot hold, and the reader's day. */
function fileNameOf(title: string, now: Date): string {
  const two = (value: number): string => String(value).padStart(2, "0");
  const day = `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  // eslint-disable-next-line no-control-regex -- a control character is one of the things a file name cannot hold
  const name = title.replace(/[\s\\/:*?"<>|\u0000-\u001F]+/g, " ").trim();
  return `${name === "" ? "" : `${name} `}${day}.xlsx`;
}

export interface ListExportOptions<T extends object> {
  readonly title: string;
  /** The columns the file has, in order. */
  readonly columns: readonly GridColumn<T>[];
  /** Loads a page of the list as it is shown now; called once when an export starts, so a filter changed meanwhile does not mix two lists. */
  readonly loader: () => (query: ExportPageQuery, signal: AbortSignal) => Promise<Page<T>>;
  readonly limit: number;
  /** The columns whose property is the id of another record, by the column's id, and how its name is read. */
  readonly names?: Readonly<Record<string, NamesReader | undefined>> | undefined;
  /** The labels of the properties the list does not carry, named when the file is saved. */
  readonly leftOut?: readonly string[] | undefined;
  /** True when there is nothing to export. */
  readonly empty: boolean;
}

export interface ListExport {
  /** _Export to Excel_, and while it runs the progress and _Cancel export_. */
  readonly actions: ReactNode;
  /** The question about a list longer than the limit. */
  readonly dialog: ReactNode;
  /** Why an export failed, when there is no toast to say it. */
  readonly problem: Problem | undefined;
}

/** The export of a list to an Excel file: every page of the list's own operation, so it holds what the person may read and nothing else. */
export function useListExport<T extends object>(options: ListExportOptions<T>): ListExport {
  const t = useT();
  const culture = useCulture();
  const toasts = useToast();
  const toastsShown = useToastsShown();
  const [ask, dialog] = useAsk();
  const [progress, setProgress] = useState<{ readonly count: number; readonly total?: number } | undefined>(
    undefined,
  );
  const [problem, setProblem] = useState<Problem | undefined>(undefined);
  const running = useRef<AbortController | undefined>(undefined);
  useEffect(
    () => () => {
      running.current?.abort();
    },
    [],
  );
  const { title, columns, loader, limit } = options;
  const number = (value: number): string => new Intl.NumberFormat(culture).format(value);

  /** The names of the records the rows point at, for the columns that are in the file; `missing` counts the records whose id stays. */
  const linkedNames = async (
    rows: readonly T[],
    signal: AbortSignal,
  ): Promise<{
    readonly byColumn: ReadonlyMap<string, ReadonlyMap<string, string>>;
    readonly missing: number;
  }> => {
    // Two columns can point at the same kind of record (a customer and a payer): they share a reader, and a record is read once.
    const wanted = new Map<NamesReader, { readonly columns: string[]; readonly ids: Set<string> }>();
    for (const { id: column } of columns) {
      const reader = options.names?.[column];
      if (reader === undefined) {
        continue;
      }
      const entry = wanted.get(reader) ?? { columns: [], ids: new Set<string>() };
      wanted.set(reader, entry);
      entry.columns.push(column);
      for (const row of rows) {
        const id = propertyOf(row, column);
        if (typeof id === "string" && id !== "") {
          entry.ids.add(id);
        }
      }
    }
    const byColumn = new Map<string, ReadonlyMap<string, string>>();
    let missing = 0;
    for (const [reader, entry] of wanted) {
      const names = await readNames(reader, [...entry.ids], signal);
      missing += [...entry.ids].filter((id) => !names.has(id)).length;
      for (const column of entry.columns) {
        byColumn.set(column, names);
      }
    }
    return { byColumn, missing };
  };

  /** Runs one piece of the export: shows the progress meanwhile, says nothing when the person cancelled, and why when it failed. */
  const run = async (work: (signal: AbortSignal) => Promise<void>): Promise<void> => {
    if (running.current !== undefined) {
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    setProblem(undefined);
    setProgress({ count: 0 });
    try {
      await work(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) {
        const failure = problemOf(error);
        if (toastsShown) {
          toasts.problem(failure);
        } else {
          setProblem(failure);
        }
      }
    } finally {
      if (running.current === controller) {
        running.current = undefined;
        setProgress(undefined);
      }
    }
  };

  const save = async (rows: readonly T[], signal: AbortSignal): Promise<void> => {
    const { byColumn, missing } = await linkedNames(rows, signal);
    const cellOf = (column: GridColumn<T>, row: T): GridValue => {
      const names = byColumn.get(column.id);
      const id = names === undefined ? undefined : propertyOf(row, column.id);
      return typeof id === "string" ? (names?.get(id) ?? id) : exportValueOf(column, row);
    };
    // Loaded now, so a page costs nothing more until somebody exports.
    const { writeXlsx } = await import("./xlsx.ts");
    const file = await writeXlsx({
      name: title,
      headers: columns.map((column) => column.header),
      rows: rows.map((row) => columns.map((column) => cellOf(column, row))),
    });
    if (!signal.aborted) {
      saveFile(file, fileNameOf(title, new Date()));
      const done = t("shell.export.done", { count: number(rows.length) });
      const notes = [
        ...(missing === 0 ? [] : [t("shell.export.ids", { count: number(missing) })]),
        ...(options.leftOut === undefined || options.leftOut.length === 0
          ? []
          : [t("shell.export.leftOut", { fields: options.leftOut.join(", ") })]),
      ];
      toasts.notify([done, ...notes].join(". "), notes.length === 0 ? "success" : "info");
    }
  };

  const question = (detail: string): Parameters<typeof ask>[0] => ({
    title: t("shell.export.limit.title"),
    detail,
    confirmLabel: t("shell.export.limit.confirm", { limit: number(limit) }),
    cancelLabel: t("shell.export.limit.cancel"),
  });

  /** Reads the list to its end or to the limit. A list that is longer is never cut without asking: `accepted` is true once the person agreed. */
  const collect = async (
    load: ReturnType<typeof loader>,
    accepted: boolean,
    signal: AbortSignal,
  ): Promise<void> => {
    const rows: T[] = [];
    let cursor: string | undefined;
    let total: number | undefined;
    for (;;) {
      const page = await load(
        { limit: largestPage, ...(cursor === undefined ? { includeTotal: true } : { cursor }) },
        signal,
      );
      signal.throwIfAborted();
      rows.push(...page.items);
      total ??= page.totalCount ?? undefined;
      if (total !== undefined && total > limit && !accepted) {
        ask(question(t("shell.export.limit.total", { total: number(total), limit: number(limit) })), () => {
          void run((next) => collect(load, true, next));
        });
        return;
      }
      setProgress({
        count: Math.min(rows.length, limit),
        ...(total === undefined ? {} : { total: Math.min(total, limit) }),
      });
      const next = page.nextCursor ?? undefined;
      if (rows.length > limit || (rows.length === limit && next !== undefined)) {
        const first = rows.slice(0, limit);
        if (accepted) {
          await save(first, signal);
        } else {
          // The screen does not pass `includeTotal` on, so the limit is noticed only here; what was read is kept for the answer.
          ask(question(t("shell.export.limit.more", { limit: number(limit) })), () => {
            void run((later) => save(first, later));
          });
        }
        return;
      }
      if (next === undefined || next === cursor) {
        await save(rows, signal);
        return;
      }
      cursor = next;
    }
  };

  const actions = (
    <>
      {progress === undefined ? null : (
        <>
          <Text as="span" size="sm" tone="muted" role="status">
            {progress.total === undefined
              ? t("shell.export.progress", { count: number(progress.count) })
              : t("shell.export.progressOf", {
                  count: number(progress.count),
                  total: number(progress.total),
                })}
          </Text>
          <Button
            variant="ghost"
            onClick={() => {
              running.current?.abort();
              running.current = undefined;
              setProgress(undefined);
            }}
          >
            {t("shell.export.cancel")}
          </Button>
        </>
      )}
      <Button
        variant="outline"
        disabled={options.empty}
        // Not `disabled` while it runs, which would drop the keyboard's place on the page; a second press does nothing.
        aria-disabled={progress !== undefined}
        onClick={() => {
          const load = loader();
          void run((signal) => collect(load, false, signal));
        }}
      >
        {t("shell.export.button")}
      </Button>
    </>
  );
  return { actions, dialog, problem };
}
