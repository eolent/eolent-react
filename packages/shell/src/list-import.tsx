import { createContext, use, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ApiError } from "@eolent/api-client";
import type { Problem } from "@eolent/api-client";
import { useAccess } from "@eolent/core/react";
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogFooter,
  Input,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
} from "@eolent/ui";
import { newIdempotencyKey, problemOf } from "./data.tsx";
import { useCulture, useT } from "./i18n.tsx";
import type { ImportAnswer, ImportColumn, ImportDescription } from "./import-types.ts";
import type { SheetError, SheetRows } from "./import-rows.ts";
import type { MessageValues } from "./translator.ts";
import { ProblemAlert } from "./problem.tsx";
import { saveFile } from "./save-file.ts";
import { useToast } from "./toast.tsx";

export type {
  ImportAnswer,
  ImportColumn,
  ImportDescription,
  ImportFieldType,
  ImportRequestOptions,
  ImportRowError,
} from "./import-types.ts";

/** How many rows one file holds unless the application says otherwise: the default limit of a backend (spec/import.md section 7). */
export const defaultImportLimit = 5000;

// A workbook of the limit of rows is a few megabytes; a file far beyond that would only freeze the page.
const largestFile = 20 * 1024 * 1024;
const shownErrors = 100;

type Translate = (key: string, values?: MessageValues) => string;

const ImportLimit = createContext(defaultImportLimit);

/** An application's settings of the import: `maxRows` is the limit of rows of its backend (`Eolent__Import__MaxRows`), when the operator changed it. */
export function ImportSettingsProvider(props: {
  readonly maxRows: number;
  readonly children: ReactNode;
}): ReactNode {
  return <ImportLimit value={props.maxRows}>{props.children}</ImportLimit>;
}

/** What `ListImport` is given: the title of the list, the description of its import, and what to do after records were created (load the list again). */
export interface ListImportProps {
  readonly title: string;
  readonly description: ImportDescription;
  readonly onImported: () => void;
}

/** _Import from Excel_ of a list, with its dialog; nothing for a person who lacks one of the permissions. `ListPage` draws it for `importRows`; a page that lays itself out puts it among its own actions. */
export function ListImport(props: ListImportProps): ReactNode {
  const t = useT();
  const access = useAccess();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!props.description.permissions.every((permission) => access?.has(permission) === true)) {
    return null;
  }
  const close = (): void => {
    setOpen(false);
    setBusy(false);
  };
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("shell.import.button")}
      </Button>
      <Dialog
        open={open}
        wide
        dismissible={!busy}
        title={t("shell.import.title", { title: props.title })}
        onClose={close}
      >
        <ImportForm {...props} onBusy={setBusy} onClose={close} />
      </Dialog>
    </>
  );
}

/** A file as it was read, its rows converted and, once the server answered, what it said. */
interface Checked {
  readonly sheet: string;
  readonly otherSheets: number;
  readonly rows: SheetRows;
  readonly answer?: ImportAnswer;
  /** The key of the create that follows this check: every repeat of it sends the same one. */
  readonly key?: string;
}

type Step = "idle" | "checking" | "importing";

function ImportForm(props: {
  readonly title: string;
  readonly description: ImportDescription;
  readonly onImported: () => void;
  readonly onBusy: (busy: boolean) => void;
  readonly onClose: () => void;
}): ReactNode {
  const { description } = props;
  const t = useT();
  const culture = useCulture();
  const toasts = useToast();
  const limit = use(ImportLimit);
  const [step, setStep] = useState<Step>("idle");
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const chooser = useRef<HTMLInputElement>(null);
  const fileNameId = useId();
  const [checked, setChecked] = useState<Checked | undefined>(undefined);
  const [created, setCreated] = useState<ImportAnswer | undefined>(undefined);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const [problem, setProblem] = useState<Problem | undefined>(undefined);
  const running = useRef<AbortController | undefined>(undefined);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(
    () => () => {
      running.current?.abort();
    },
    [],
  );
  // The button that was pressed is gone when the import is done: the keyboard goes to the one that is left.
  useEffect(() => {
    if (created !== undefined) {
      closeButton.current?.focus();
    }
  }, [created]);
  const number = (value: number): string => new Intl.NumberFormat(culture).format(value);
  // The properties that together tell records apart, as the columns of the file call them.
  const keys = [description.keyName ?? []]
    .flat()
    .map((name) => description.columns.find((column) => column.name === name)?.label ?? name);

  /** Runs one step, one at a time: a newer one (another file) cancels the one before it, and a cancelled one says nothing. */
  const run = async (next: Step, work: (signal: AbortSignal) => Promise<void>): Promise<void> => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setStep(next);
    setRefusal(undefined);
    setProblem(undefined);
    try {
      await work(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) {
        const words = plainWords(error);
        if (words === undefined) {
          setProblem(problemOf(error));
        } else {
          setRefusal(words);
        }
      }
    } finally {
      if (running.current === controller) {
        running.current = undefined;
        setStep("idle");
        props.onBusy(false);
      }
    }
  };

  /** The refusals a person can do something about, in their own words. */
  const plainWords = (error: unknown): string | undefined => {
    if (!(error instanceof ApiError)) {
      return undefined;
    }
    if (error.status === 413) {
      return t("shell.import.problem.tooLarge");
    }
    if (error.status === 403) {
      return t("shell.import.problem.forbidden");
    }
    const items = (error.problem.errors ?? []) as readonly {
      readonly code?: string;
      readonly pointer?: string;
    }[];
    return error.status === 400 &&
      items.some((item) => item.pointer === "/rows" && item.code === "Eolent.Validation.OutOfRange")
      ? t("shell.import.problem.serverLimit")
      : undefined;
  };

  const check = async (sheet: Omit<Checked, "answer" | "key">, signal: AbortSignal): Promise<void> => {
    const answer = await description.run(sheet.rows.rows, { dryRun: true, signal });
    signal.throwIfAborted();
    setChecked({ ...sheet, answer, key: newIdempotencyKey() });
  };

  const choose = (file: File): void => {
    setFileName(file.name);
    setChecked(undefined);
    setCreated(undefined);
    void run("checking", async (signal) => {
      if (file.size > largestFile) {
        setRefusal(t("shell.import.problem.tooLarge"));
        return;
      }
      // Loaded now: a page costs nothing more until somebody imports.
      const [{ readSheetContents }, { rowsOf }] = await Promise.all([
        import("./xlsx-read.ts"),
        import("./import-rows.ts"),
      ]);
      let contents;
      try {
        contents = await readSheetContents(file);
      } catch {
        const extension = file.name.slice(file.name.lastIndexOf(".") + 1).toLowerCase();
        const why = extension === "csv" ? "csv" : extension === "xlsx" ? "unreadable" : "notXlsx";
        setRefusal(t(`shell.import.problem.${why}`));
        return;
      }
      signal.throwIfAborted();
      const rows = rowsOf(contents, description.columns, culture, t);
      const read = { sheet: contents.sheet, otherSheets: contents.otherSheets, rows };
      if (rows.problems.length > 0) {
        setChecked(read);
        return;
      }
      if (rows.rows.length > limit) {
        setRefusal(
          t("shell.import.problem.tooMany", { count: number(rows.rows.length), limit: number(limit) }),
        );
        return;
      }
      setChecked(read);
      await check(read, signal);
    });
  };

  const template = (): void => {
    void run("idle", async () => {
      const [{ writeXlsx }, { headersOf }] = await Promise.all([
        import("./xlsx.ts"),
        import("./import-rows.ts"),
      ]);
      const headers = headersOf(description.columns);
      const file = await writeXlsx({
        name: props.title,
        headers,
        rows: [],
        textColumns: description.columns.flatMap((column, at) =>
          column.type === "string" ||
          column.type === "guid" ||
          column.type === "json" ||
          column.textName !== undefined
            ? [at]
            : [],
        ),
      });
      // eslint-disable-next-line no-control-regex -- a control character is one of the things a file name cannot hold
      const name = props.title.replace(/[\s\\/:*?"<>|\u0000-\u001F]+/g, " ").trim();
      saveFile(file, `${name} ${t("shell.import.templateName")}.xlsx`.trim());
    });
  };

  const errors = checked === undefined ? [] : errorsOf(checked, description, t);
  const wrongRows = new Set(errors.map((error) => error.row)).size;
  const count = checked?.answer?.wouldCreate ?? 0;
  const ready = checked?.answer !== undefined && errors.length === 0 && count > 0 && created === undefined;

  const confirm = (): void => {
    if (step !== "idle" || checked?.key === undefined) {
      return;
    }
    const { rows, key } = checked;
    props.onBusy(true);
    void run("importing", async (signal) => {
      const answer = await description.run(rows.rows, { dryRun: false, idempotencyKey: key, signal });
      signal.throwIfAborted();
      if (answer.errors.length > 0) {
        // Data changed since the check: what is wrong now is shown, and nothing was created.
        setChecked({ sheet: checked.sheet, otherSheets: checked.otherSheets, rows, answer });
        return;
      }
      setCreated(answer);
      props.onImported();
      toasts.notify(t("shell.import.done", { count: answer.created ?? 0 }), "success");
    });
  };

  const download = async (): Promise<void> => {
    const { writeXlsx } = await import("./xlsx.ts");
    const file = await writeXlsx({
      name: t("shell.import.errors.caption"),
      headers: [
        t("shell.import.errors.row"),
        t("shell.import.errors.column"),
        t("shell.import.errors.value"),
        t("shell.import.errors.message"),
      ],
      rows: errors.map((error) => [error.row, error.column, error.value, error.message]),
    });
    saveFile(file, `${t("shell.import.errors.caption")}.xlsx`);
  };

  return (
    <Stack>
      <Text size="base">{t("shell.import.intro", { limit: number(limit) })}</Text>
      {keys.length === 0 ? null : (
        <Text size="sm" tone="muted">
          {t(keys.length === 1 ? "shell.import.keyed" : "shell.import.keyedTogether", {
            key: new Intl.ListFormat(culture, { type: "conjunction" }).format(keys),
          })}
        </Text>
      )}
      <Stack direction="horizontal" gap="sm" wrap>
        {/* Every step cancels the one before it: the template may not cancel a check or a create and hide what came of it. */}
        <Button variant="outline" disabled={step !== "idle"} onClick={template}>
          {t("shell.import.template")}
        </Button>
      </Stack>
      {/* The browser's own chooser says "No file chosen" once it is emptied, which it has to be to read the same file again: it stays hidden behind a button, and the name is ours. */}
      {created === undefined ? (
        <>
          <Input
            ref={chooser}
            hidden
            type="file"
            aria-label={t("shell.import.file")}
            // The others are offered too, so that a person who chooses one is told what to do.
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.csv,.xls,.ods"
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              // The same name chosen again, after it was corrected, is read again.
              event.target.value = "";
              if (file !== undefined) {
                choose(file);
              }
            }}
          />
          <Stack direction="horizontal" gap="sm" wrap>
            <Button
              variant="outline"
              disabled={step === "importing"}
              aria-describedby={fileName === undefined ? undefined : fileNameId}
              onClick={() => {
                chooser.current?.click();
              }}
            >
              {t("shell.import.file")}
            </Button>
          </Stack>
        </>
      ) : null}
      {/* One live region that stays, so that each change of what it says is announced. */}
      <Stack gap="xs" role="status">
        {fileName === undefined ? null : (
          <Text size="base" id={fileNameId}>
            {t("shell.import.chosen", { name: fileName })}
          </Text>
        )}
        {step === "checking" ? <Text size="base">{t("shell.import.reading")}</Text> : null}
        {step === "importing" ? <Text size="base">{t("shell.import.importing")}</Text> : null}
        {created === undefined ? null : (
          <>
            <Text size="base">{t("shell.import.done", { count: created.created ?? 0 })}</Text>
            {created.skipped === 0 ? null : (
              <Text size="base">{t("shell.import.skipped", { count: created.skipped })}</Text>
            )}
          </>
        )}
        {created === undefined && checked?.answer !== undefined && step === "idle" ? (
          errors.length > 0 ? (
            <Text size="base">{t("shell.import.wrong", { count: wrongRows })}</Text>
          ) : (
            <>
              <Text size="base">
                {count === 0 ? t("shell.import.nothing") : t("shell.import.willCreate", { count })}
              </Text>
              {checked.answer.skipped === 0 ? null : (
                <Text size="base">{t("shell.import.skipped", { count: checked.answer.skipped })}</Text>
              )}
              {keys.length === 0 && checked.answer.skipped === 0 && count > 0 ? (
                <Text size="base">{t("shell.import.again")}</Text>
              ) : null}
            </>
          )
        ) : null}
      </Stack>
      {checked === undefined || created !== undefined ? null : (
        <>
          {checked.otherSheets === 0 ? null : (
            <Text size="sm" tone="muted">
              {t("shell.import.sheets", { sheet: checked.sheet })}
            </Text>
          )}
          {checked.rows.problems.length === 0 && checked.rows.missing.length > 0 ? (
            <Text size="sm" tone="muted">
              {t("shell.import.missing", { names: checked.rows.missing.join(", ") })}
            </Text>
          ) : null}
          {checked.rows.problems.map((found) => (
            <Alert key={found.key} variant="destructive">
              <AlertDescription>
                {t(`shell.import.problem.${found.key}`, { names: found.names.join(", ") })}
              </AlertDescription>
            </Alert>
          ))}
        </>
      )}
      {refusal === undefined ? null : (
        <Alert variant="destructive">
          <AlertDescription>{refusal}</AlertDescription>
        </Alert>
      )}
      {problem === undefined ? null : <ProblemAlert problem={problem} />}
      {errors.length === 0 || created !== undefined ? null : (
        <ErrorTable errors={errors} truncated={checked?.answer?.errorsTruncated === true} />
      )}
      <DialogFooter>
        {errors.length === 0 || created !== undefined ? null : (
          <Button
            variant="outline"
            onClick={() => {
              void download();
            }}
          >
            {t("shell.import.errors.download")}
          </Button>
        )}
        {checked?.rows.problems.length === 0 &&
        created === undefined &&
        step !== "importing" &&
        (errors.length > 0 || checked.answer === undefined) ? (
          <Button
            variant="outline"
            aria-disabled={step !== "idle"}
            onClick={() => {
              if (step === "idle") {
                void run("checking", (signal) =>
                  check(
                    { sheet: checked.sheet, otherSheets: checked.otherSheets, rows: checked.rows },
                    signal,
                  ),
                );
              }
            }}
          >
            {t("shell.import.recheck")}
          </Button>
        ) : null}
        <Button ref={closeButton} variant="outline" disabled={step === "importing"} onClick={props.onClose}>
          {created === undefined ? t("shell.import.cancel") : t("shell.import.close")}
        </Button>
        {ready ? (
          // Not `disabled` while it runs, which would drop the keyboard's place; a second press does nothing.
          <Button aria-disabled={step !== "idle"} onClick={confirm}>
            {t("shell.import.confirm", { count })}
          </Button>
        ) : null}
      </DialogFooter>
    </Stack>
  );
}

/** What is wrong, in the order of the sheet: what the cells themselves say, and what the server says about the rows, once per cell. */
function errorsOf(checked: Checked, description: ImportDescription, t: Translate): readonly SheetError[] {
  const local = checked.rows.errors;
  if (checked.answer === undefined) {
    return local;
  }
  const columnOf = (field: string): ImportColumn | undefined =>
    description.columns.find((c) => c.name === field || c.textName === field);
  const headers = checked.rows.headers;
  const said = new Set(local.map((error) => `${String(error.row)} ${error.column}`));
  const server = checked.answer.errors.flatMap((error): SheetError[] => {
    const row = checked.rows.rowNumbers[error.row - 1] ?? error.row;
    const found = columnOf(error.field ?? "");
    // The header as the file has it, as the errors of the cells name it.
    const column =
      found === undefined
        ? (error.field ?? "")
        : (headers[description.columns.indexOf(found)] ?? found.label);
    if (said.has(`${String(row)} ${column}`)) {
      return [];
    }
    // Only a column of the description has a value here; a secret is never one.
    const value = found === undefined ? "" : (checked.rows.typed[error.row - 1]?.[found.name] ?? "");
    const message =
      error.code === "Eolent.Validation.Duplicate"
        ? duplicateOf(checked.rows, description, error.row - 1, found?.name, t)
        : undefined;
    return [{ row, column, value, message: message ?? messageOf(error.code, error.detail, t) }];
  });
  return [...local, ...server].sort((a, b) => a.row - b.row);
}

// Rows of the file that are one record are told apart from a record that is there already: the server's code is the same for both.
function duplicateOf(
  rows: SheetRows,
  description: ImportDescription,
  at: number,
  field: string | undefined,
  t: Translate,
): string | undefined {
  const keys = [description.keyName ?? []].flat();
  const names = field === undefined || keys.includes(field) ? keys : [field];
  if (names.length === 0) return undefined;
  const properties = names.map((name) => description.columns.find((c) => c.name === name)?.textName ?? name);
  const valueOf = (row: Readonly<Record<string, unknown>>): string =>
    JSON.stringify(
      properties.map((p) => {
        const value = row[p];
        return typeof value === "string" ? value.trim().toLowerCase() : (value ?? "");
      }),
    );
  const mine = valueOf(rows.rows[at] ?? {});
  const same = rows.rowNumbers.filter((_, i) => valueOf(rows.rows[i] ?? {}) === mine);
  if (same.length > 1) {
    const shown = same.slice(0, 10).join(", ");
    return t("shell.import.code.duplicateRows", { rows: same.length > 10 ? `${shown}, …` : shown });
  }
  return field === undefined ? undefined : t("shell.import.code.exists");
}

const codes: Readonly<Record<string, string>> = {
  "Eolent.Validation.Required": "required",
  "Eolent.Validation.Invalid": "invalid",
  "Eolent.Validation.Duplicate": "duplicate",
  "Eolent.Validation.Ambiguous": "ambiguous",
  "Eolent.Validation.UnknownValue": "unknown",
};

// The server words its errors itself (`detail`); a code without words gets the kit's, or shows as itself.
function messageOf(code: string, detail: string | null | undefined, t: (key: string) => string): string {
  if (detail !== null && detail !== undefined && detail.length > 0) {
    return detail;
  }
  const known = codes[code];
  return known === undefined ? code : t(`shell.import.code.${known}`);
}

function ErrorTable(props: {
  readonly errors: readonly SheetError[];
  readonly truncated: boolean;
}): ReactNode {
  const t = useT();
  return (
    <Stack gap="xs">
      <Table aria-label={t("shell.import.errors.caption")}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("shell.import.errors.row")}</TableHead>
            <TableHead>{t("shell.import.errors.column")}</TableHead>
            <TableHead>{t("shell.import.errors.value")}</TableHead>
            <TableHead>{t("shell.import.errors.message")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.errors.slice(0, shownErrors).map((error, index) => (
            // Nothing tells two errors of one cell apart but their place.
            // eslint-disable-next-line @eslint-react/no-array-index-key -- see above
            <TableRow key={index}>
              <TableCell numeric>{error.row}</TableCell>
              <TableCell>{error.column}</TableCell>
              <TableCell>{error.value}</TableCell>
              <TableCell>{error.message}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {props.errors.length > shownErrors ? (
        <Text size="sm" tone="muted">
          {t("shell.import.errors.shown", { count: shownErrors })}
        </Text>
      ) : null}
      {props.truncated ? (
        <Text size="sm" tone="muted">
          {t("shell.import.errors.truncated")}
        </Text>
      ) : null}
    </Stack>
  );
}
