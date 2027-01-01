import {
  Button,
  Detail,
  DetailList,
  FieldLabelsHidden,
  Inline,
  Panel,
  Section,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
} from "@eolent/ui";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Fields, RecordValue, validateValues } from "./forms.tsx";
import type { FieldSpec, Values } from "./forms.tsx";
import { useT } from "./i18n.tsx";
import { onMac } from "./platform.ts";

/** The lines of a record that are edited and saved together with it: the fields of one line, what the server computes per line and for the record, and the call that asks it. */
export interface LinesSpec {
  /** The heading of the lines, already localized. */
  readonly title: string;
  /** The fields of one line that a person writes, in the order of the columns. */
  readonly specs: readonly FieldSpec[];
  /** What the server computes for a line (its `amount`); shown, never edited and never computed here. */
  readonly computed?: readonly FieldSpec[];
  /** What the server computes for the whole record (its `total`), shown under the lines. */
  readonly totals?: readonly FieldSpec[];
  /** The values of a line as the text of its fields; a text as it is and a number or a boolean as its text when left out. */
  readonly valuesOf?: (line: object) => Values;
  /** The values a new line starts with (a checkbox `"false"`); empty texts when left out. A new line that still has these values is not sent. */
  readonly empty?: Values;
}

/** One line as it is sent: the whole set of lines is sent, a line with its `id` changes that line, one without is new, a line of the record that is not there is deleted. */
export interface LineDraft {
  readonly id?: string;
  readonly values: Values;
}

/** Asks what the record would become with these lines; nothing is written. The answer has `lines` in the order sent (each with the computed properties, left out where a line is not finished) and the totals. */
export type LinesPreview = (lines: readonly LineDraft[], signal: AbortSignal) => Promise<object>;

interface Row {
  readonly key: string;
  readonly id?: string | undefined;
  readonly values: Values;
  readonly original: Values;
  /** The saved line, for its computed values. */
  readonly line?: object | undefined;
  readonly removed: boolean;
}

interface Sent {
  readonly key: string;
  readonly id?: string | undefined;
  readonly values: Values;
}

/** The state of the lines of an open form. */
export interface LinesState {
  readonly spec: LinesSpec;
  readonly rows: readonly Row[];
  /** True when the lines differ from the saved ones. */
  readonly dirty: boolean;
  /** The messages of the client-side rules, keyed `<row>/<field>`. */
  readonly errors: Readonly<Record<string, string>>;
  /** The rows of the last save, in the order sent: what `/lines/2/quantity` of a refusal points at. */
  readonly sentKeys: readonly string[];
  /** The lines to send, in order: without the removed ones and the new ones nobody wrote into. */
  readonly drafts: () => readonly Sent[];
  /** Checks every line with the rules of its fields and remembers which rows are sent; false when nothing may be sent. */
  readonly check: () => readonly LineDraft[] | undefined;
  readonly add: () => string;
  readonly remove: (key: string) => void;
  readonly restore: (key: string) => void;
  readonly change: (key: string, field: string, value: string) => void;
}

function valueText(value: unknown): string {
  return typeof value === "string"
    ? value
    : typeof value === "number" || typeof value === "boolean"
      ? value.toString()
      : "";
}

function sameValues(spec: LinesSpec, left: Values, right: Values): boolean {
  return spec.specs.every(({ name }) => (left[name] ?? "").trim() === (right[name] ?? "").trim());
}

function emptyValues(spec: LinesSpec): Values {
  return Object.fromEntries(
    spec.specs.map((field) => [
      field.name,
      spec.empty?.[field.name] ?? (field.type === "checkbox" ? "false" : ""),
    ]),
  );
}

function rowsOf(spec: LinesSpec, lines: readonly object[]): Row[] {
  return lines.map((line, index) => {
    const source = line as Readonly<Record<string, unknown>>;
    const values =
      spec.valuesOf?.(line) ??
      Object.fromEntries(spec.specs.map(({ name }) => [name, valueText(source[name])]));
    const id = typeof source.id === "string" ? source.id : undefined;
    return { key: id ?? `line-${String(index)}`, id, values, original: values, line, removed: false };
  });
}

function isBlank(spec: LinesSpec, row: Row): boolean {
  return row.id === undefined && sameValues(spec, row.values, row.original);
}

/** The state of the lines of a form, started from the saved lines (none for a new record). The form is mounted again for another version of the record, so the state is taken once. */
export function useLines(spec: LinesSpec, saved: readonly object[] = []): LinesState {
  const t = useT();
  const [rows, setRows] = useState<readonly Row[]>(() => rowsOf(spec, saved));
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [sentKeys, setSentKeys] = useState<readonly string[]>([]);
  const next = useRef(0);
  const sending = (): Row[] => rows.filter((row) => !row.removed && !isBlank(spec, row));
  const drafts = (): readonly Sent[] =>
    sending().map((row) => ({ key: row.key, id: row.id, values: row.values }));
  const check = (): readonly LineDraft[] | undefined => {
    const found: Record<string, string> = {};
    const list = sending();
    for (const row of list) {
      for (const [field, message] of Object.entries(validateValues(spec.specs, row.values, t))) {
        found[`${row.key}/${field}`] = message;
      }
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return undefined;
    }
    setSentKeys(list.map((row) => row.key));
    return list.map(({ id, values }) => (id === undefined ? { values } : { id, values }));
  };
  const add = (): string => {
    next.current += 1;
    const key = `new-${String(next.current)}`;
    const values = emptyValues(spec);
    setRows((current) => [...current, { key, values, original: values, removed: false }]);
    return key;
  };
  const setRemoved = (key: string, removed: boolean): void => {
    setRows((current) =>
      // A new line nobody wrote into has nothing to undo.
      removed && current.some((row) => row.key === key && isBlank(spec, row))
        ? current.filter((row) => row.key !== key)
        : current.map((row) => (row.key === key ? { ...row, removed } : row)),
    );
  };
  const change = (key: string, field: string, value: string): void => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, values: { ...row.values, [field]: value } } : row)),
    );
    const marked = `${key}/${field}`;
    if (errors[marked] !== undefined) {
      const row = rows.find((candidate) => candidate.key === key);
      const again = validateValues(spec.specs, { ...row?.values, [field]: value }, t, [field])[field];
      setErrors((current) => {
        const rest = Object.fromEntries(Object.entries(current).filter(([name]) => name !== marked));
        return again === undefined ? rest : { ...rest, [marked]: again };
      });
    }
  };
  const dirty = rows.some((row) =>
    row.id === undefined
      ? !row.removed && !isBlank(spec, row)
      : row.removed || !sameValues(spec, row.values, row.original),
  );
  return {
    spec,
    rows,
    dirty,
    errors,
    sentKeys,
    drafts,
    check,
    add,
    remove: (key) => {
      setRemoved(key, true);
    },
    restore: (key) => {
      setRemoved(key, false);
    },
    change,
  };
}

/** The refusals of the server that point into the lines (`lines/2/quantity`), by row and field; `general` is what points at the lines as a whole. */
function refusals(
  fields: Readonly<Record<string, string>>,
  sentKeys: readonly string[],
): {
  readonly cells: Readonly<Record<string, string>>;
  readonly general: readonly { readonly key: string | undefined; readonly message: string }[];
} {
  const cells: Record<string, string> = {};
  const general: { key: string | undefined; message: string }[] = [];
  for (const [pointer, message] of Object.entries(fields)) {
    const [head, index, field] = pointer.split("/");
    if (head !== "lines") {
      continue;
    }
    const key = index === undefined ? undefined : sentKeys[Number(index)];
    if (key === undefined || field === undefined) {
      general.push({ key, message });
    } else {
      cells[`${key}/${field}`] ??= message;
    }
  }
  return { cells, general };
}

/** Ctrl+Enter (Cmd+Enter) saves the form it is pressed in: the `onKeyDown` of the `<form>`. */
export function submitOnModEnter(event: KeyboardEvent<HTMLFormElement>): void {
  const open = (event.target as HTMLElement).getAttribute("aria-expanded") === "true";
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing && !open) {
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }
}

interface Answer {
  readonly input: string;
  readonly keys: readonly string[];
  readonly value: object | undefined;
}

const previewDelay = 400;

/** What the server says the lines make, asked 400 ms after the last change; an older request is cancelled. `stale` while what is shown is not of what is typed. */
function usePreview(
  lines: LinesState,
  preview: LinesPreview | undefined,
  head: string,
  fresh: boolean,
): { readonly answer: Answer | undefined; readonly stale: boolean; readonly failed: boolean } {
  const t = useT();
  const drafts = lines.drafts().map((draft) => {
    // A value the field's rules refuse is left out, so typing never gets the preview refused: the line then has no amount.
    const bad = validateValues(
      lines.spec.specs.map((spec) => ({ ...spec, required: false })),
      draft.values,
      t,
    );
    return {
      ...draft,
      values: Object.fromEntries(
        Object.entries(draft.values).map(([name, value]) => [name, bad[name] === undefined ? value : ""]),
      ),
    };
  });
  const input = JSON.stringify([head, drafts]);
  const [first] = useState(input);
  const [answer, setAnswer] = useState<Answer | undefined>(undefined);
  const latest = useRef({ preview, drafts });
  useEffect(() => {
    latest.current = { preview, drafts };
  });
  // Nothing changed from the saved record: its own computed values are right, and nothing is asked.
  const asked = preview !== undefined && !(input === first && answer === undefined && fresh);
  useEffect(() => {
    if (!asked) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const { preview: ask, drafts: sent } = latest.current;
      const keys = sent.map((draft) => draft.key);
      ask?.(
        sent.map(({ id, values }) => (id === undefined ? { values } : { id, values })),
        controller.signal,
      ).then(
        (value) => {
          if (!controller.signal.aborted) {
            setAnswer({ input, keys, value });
          }
        },
        () => {
          if (!controller.signal.aborted) {
            setAnswer({ input, keys, value: undefined });
          }
        },
      );
    }, previewDelay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [asked, input]);
  const current = answer?.input === input;
  return {
    answer,
    stale: asked && !current,
    failed: current && answer.value === undefined,
  };
}

/** A column of numbers lines up on the end, its heading too. */
function isNumeric(spec: FieldSpec): boolean {
  return (
    spec.type === "integer" ||
    spec.type === "decimal" ||
    spec.display === "number" ||
    spec.display === "money"
  );
}

// The width below which a line is a block of its own fields rather than a row of a table (the kit's `sm`).
const narrowQuery = "(max-width: 639px)";

function useNarrow(): boolean {
  const subscribe = useCallback((changed: () => void) => {
    const list = typeof window.matchMedia === "function" ? window.matchMedia(narrowQuery) : undefined;
    list?.addEventListener("change", changed);
    return () => {
      list?.removeEventListener("change", changed);
    };
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia === "function" && window.matchMedia(narrowQuery).matches,
    () => false,
  );
}

function Totals(props: {
  readonly specs: readonly FieldSpec[];
  readonly record: object | undefined;
  readonly stale?: boolean;
  readonly failed?: boolean;
}): ReactNode {
  const t = useT();
  if (props.specs.length === 0) {
    return null;
  }
  return (
    <Stack gap="sm">
      <DetailList columns={1}>
        {props.specs.map((spec) => (
          <Detail key={spec.name} label={spec.label} look="total">
            <RecordValue spec={spec} record={props.record ?? {}} />
          </Detail>
        ))}
      </DetailList>
      <div role="status">
        {props.failed === true ? (
          <Text size="sm" tone="muted">
            {t("shell.lines.previewFailed")}
          </Text>
        ) : props.stale === true ? (
          <Text size="sm" tone="muted">
            {t("shell.lines.updating")}
          </Text>
        ) : null}
      </div>
    </Stack>
  );
}

/**
 * The editor of the lines of a record, inside the record's form (nothing here saves): a table with one row per line, or one block per line on a narrow screen, _Add line_, and the totals the server answers while the person types.
 * Keys in a cell: Tab and Shift+Tab move along the row and on to the next row; Enter goes to the same field one row down and adds a row on the last one; Ctrl+Shift+Backspace removes the row, which stays with an _Undo_ until the save; Escape puts
 * the field back to what it was when it got the focus. Give the form `onKeyDown={submitOnModEnter}` for Ctrl+Enter (Cmd+Enter).
 */
export function LinesTable(props: {
  readonly lines: LinesState;
  /** The start of the ids of the fields (`record` gives `record-<row>-quantity`). */
  readonly prefix: string;
  /** The `fields` of `useChange`: the refusals that point into the lines show at their line and field. */
  readonly errors: Readonly<Record<string, string>>;
  readonly disabled?: boolean;
  /** Asks the server for the amounts and totals; left out where the server computes none. */
  readonly preview?: LinesPreview | undefined;
  /** What else the preview is made from (the fields of the head, as text): it is asked again when this changes. */
  readonly head?: string;
  /** The saved record, whose totals are shown until something changes; left out for a new one. */
  readonly record?: object;
  /** False while a field of the head is refused: the focus then stays there. */
  readonly focusErrors?: boolean;
}): ReactNode {
  const t = useT();
  const { lines, prefix, disabled = false } = props;
  const { spec, rows } = lines;
  const narrow = useNarrow();
  const container = useRef<HTMLDivElement>(null);
  const wanted = useRef<string | undefined>(undefined);
  const entered = useRef<{ readonly id: string; readonly value: string } | undefined>(undefined);
  const computed = spec.computed ?? [];
  const totals = spec.totals ?? [];
  const { answer, stale, failed } = usePreview(
    lines,
    computed.length + totals.length === 0 ? undefined : props.preview,
    props.head ?? "",
    props.record !== undefined,
  );
  const refused = refusals(props.errors, lines.sentKeys);
  const errorOf = (row: Row, field: string): string | undefined =>
    refused.cells[`${row.key}/${field}`] ?? lines.errors[`${row.key}/${field}`];

  const present = rows.filter((row) => !row.removed);
  const numberOf = (row: Row): number => present.indexOf(row) + 1;
  const idOf = (key: string, field: string): string => `${prefix}-${key}-${field}`;
  const addId = `${prefix}-add-line`;

  useEffect(() => {
    if (wanted.current !== undefined) {
      document.getElementById(wanted.current)?.focus();
      wanted.current = undefined;
    }
  });
  const invalid = [...Object.keys(refused.cells), ...Object.keys(lines.errors)].join(" ");
  const focusErrors = props.focusErrors !== false;
  useEffect(() => {
    if (invalid !== "" && focusErrors) {
      container.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [invalid, focusErrors]);

  const addLine = (field: string | undefined): void => {
    const key = lines.add();
    const name = field ?? spec.specs[0]?.name;
    if (name !== undefined) {
      wanted.current = idOf(key, name);
    }
  };
  const removeLine = (row: Row, field: string | undefined): void => {
    const index = present.indexOf(row);
    const neighbour = present[index + 1] ?? present[index - 1];
    const name = field ?? spec.specs[0]?.name;
    wanted.current = neighbour === undefined || name === undefined ? addId : idOf(neighbour.key, name);
    lines.remove(row.key);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement;
    const row = present.find((candidate) =>
      spec.specs.some((field) => idOf(candidate.key, field.name) === target.id),
    );
    const field = spec.specs.find(
      (candidate) => row !== undefined && idOf(row.key, candidate.name) === target.id,
    );
    if (row === undefined || field === undefined || event.nativeEvent.isComposing) {
      return;
    }
    // An open list of a picker takes Enter and Escape itself.
    const open = target.getAttribute("aria-expanded") === "true";
    if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) {
      if (open || target.tagName === "TEXTAREA") {
        return;
      }
      event.preventDefault();
      const below = present[present.indexOf(row) + 1];
      if (below === undefined) {
        addLine(field.name);
      } else {
        document.getElementById(idOf(below.key, field.name))?.focus();
      }
    } else if (
      // Not a shortcut of a text field: Alt or Ctrl with a delete key alone removes a word.
      event.key === "Backspace" &&
      event.ctrlKey &&
      event.shiftKey &&
      !event.altKey &&
      !event.metaKey
    ) {
      event.preventDefault();
      removeLine(row, field.name);
    } else if (event.key === "Escape" && !open) {
      const before = entered.current;
      if (before?.id === target.id && before.value !== (row.values[field.name] ?? "")) {
        // The field takes the key: a dialog around the form stays open.
        event.preventDefault();
        event.stopPropagation();
        lines.change(row.key, field.name, before.value);
      }
    }
  };
  const onFocus = (target: EventTarget): void => {
    const id = (target as HTMLElement).id;
    for (const row of present) {
      const field = spec.specs.find((candidate) => idOf(row.key, candidate.name) === id);
      if (field !== undefined && entered.current?.id !== id) {
        entered.current = { id, value: row.values[field.name] ?? "" };
      }
    }
  };

  const summary = (row: Row): string => {
    const first = spec.specs[0];
    if (first === undefined) {
      return "";
    }
    const value = row.values[first.name] ?? "";
    const named = (row.line as Readonly<Record<string, unknown>> | undefined)?.[first.labelField ?? ""];
    return typeof named === "string" && named !== ""
      ? named
      : (first.options?.find((option) => option.value === value)?.label ?? value);
  };
  const cell = (row: Row, field: FieldSpec): ReactNode => {
    const error = errorOf(row, field.name);
    // A cell has its column's heading: no group, help or width of a form.
    const plain: { -readonly [K in keyof FieldSpec]: FieldSpec[K] } = { ...field };
    delete plain.group;
    delete plain.help;
    delete plain.wide;
    return (
      <Fields
        prefix={`${prefix}-${row.key}`}
        columns={1}
        specs={[
          {
            ...(plain as FieldSpec),
            label: t("shell.lines.cell", { field: field.label, line: numberOf(row) }),
          },
        ]}
        values={row.values}
        record={row.line ?? {}}
        errors={error === undefined ? {} : { [field.name]: error }}
        disabled={disabled}
        focusErrors={false}
        onChange={(name, value) => {
          lines.change(row.key, name, value);
        }}
      />
    );
  };
  // The computed values of a line: of the latest answer; of the saved record while nothing was asked.
  const computedOf = (row: Row): object => {
    if (answer === undefined) {
      return row.line ?? {};
    }
    const answered = (answer.value as { readonly lines?: readonly object[] } | undefined)?.lines;
    const index = answer.keys.indexOf(row.key);
    return (index < 0 ? undefined : answered?.[index]) ?? {};
  };
  const removeButton = (row: Row, keyboard: boolean): ReactNode => (
    <Button
      variant="ghost"
      size="sm"
      // In the table Tab goes from field to field; Ctrl+Shift+Backspace removes from the keyboard.
      {...(keyboard ? {} : { tabIndex: -1 })}
      disabled={disabled}
      aria-label={t("shell.lines.removeLine", { line: numberOf(row) })}
      onClick={() => {
        removeLine(row, undefined);
      }}
    >
      {t("shell.lines.remove")}
    </Button>
  );
  const undo = (row: Row): ReactNode => (
    <Inline gap="sm" wrap>
      <Text tone="muted">{t("shell.lines.removed", { line: summary(row) })}</Text>
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        aria-label={t("shell.lines.undoRemove", { line: summary(row) })}
        onClick={() => {
          lines.restore(row.key);
        }}
      >
        {t("shell.lines.undo")}
      </Button>
    </Inline>
  );

  return (
    <Section title={spec.title} level={3}>
      <div
        ref={container}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          onFocus(event.target);
        }}
        onBlur={() => {
          entered.current = undefined;
        }}
      >
        <Stack>
          {refused.general.map(({ key, message }) => {
            const row = present.find((candidate) => candidate.key === key);
            return (
              <Text key={`${key ?? ""}${message}`} tone="destructive" role="alert">
                {row === undefined
                  ? message
                  : `${t("shell.lines.line", { line: numberOf(row) })}: ${message}`}
              </Text>
            );
          })}
          {rows.length === 0 ? <Text tone="muted">{t("shell.lines.none")}</Text> : null}
          {rows.length === 0 ? null : narrow ? (
            rows.map((row) =>
              row.removed ? (
                <Panel key={row.key}>{undo(row)}</Panel>
              ) : (
                <Panel key={row.key}>
                  <Stack role="group" aria-label={t("shell.lines.line", { line: numberOf(row) })}>
                    {spec.specs.map((field) => (
                      <div key={field.name}>{cell(row, field)}</div>
                    ))}
                    {computed.length === 0 ? null : (
                      <DetailList columns={1}>
                        {computed.map((field) => (
                          <Detail key={field.name} label={field.label} look="row">
                            <RecordValue spec={field} record={computedOf(row)} />
                          </Detail>
                        ))}
                      </DetailList>
                    )}
                    <Inline>{removeButton(row, true)}</Inline>
                  </Stack>
                </Panel>
              ),
            )
          ) : (
            <FieldLabelsHidden>
              <Table aria-label={spec.title}>
                <TableHeader>
                  <TableRow>
                    {[...spec.specs, ...computed].map((field) => (
                      <TableHead key={field.name} numeric={isNumeric(field)}>
                        {field.label}
                      </TableHead>
                    ))}
                    <TableHead aria-label={t("shell.lines.remove")} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) =>
                    row.removed ? (
                      <TableRow key={row.key}>
                        <TableCell colSpan={spec.specs.length + computed.length + 1}>{undo(row)}</TableCell>
                      </TableRow>
                    ) : (
                      <TableRow key={row.key}>
                        {spec.specs.map((field) => (
                          <TableCell key={field.name} valign="top">
                            {cell(row, field)}
                          </TableCell>
                        ))}
                        {computed.map((field) => (
                          <TableCell key={field.name} numeric={isNumeric(field)}>
                            <RecordValue spec={field} record={computedOf(row)} />
                          </TableCell>
                        ))}
                        <TableCell>{removeButton(row, false)}</TableCell>
                      </TableRow>
                    ),
                  )}
                </TableBody>
              </Table>
            </FieldLabelsHidden>
          )}
          <Inline gap="sm" wrap>
            <Button
              id={addId}
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => {
                addLine(undefined);
              }}
            >
              {t("shell.lines.add")}
            </Button>
            {/* A narrow screen is a phone: there is no keyboard to tell about. */}
            {narrow ? null : (
              <Text size="sm" tone="muted">
                {t(
                  "shell.lines.keys",
                  onMac()
                    ? { remove: "⌃⇧⌫", save: "⌘⏎" }
                    : { remove: t("shell.lines.keys.remove"), save: t("shell.lines.keys.save") },
                )}
              </Text>
            )}
          </Inline>
          <Totals
            specs={totals}
            record={answer === undefined ? props.record : answer.value}
            stale={stale}
            failed={failed}
          />
        </Stack>
      </div>
    </Section>
  );
}

/** The lines of a record as text, with what the server computed and the totals: the read view of a record page. */
export function LinesView(props: { readonly spec: LinesSpec; readonly record: object }): ReactNode {
  const t = useT();
  const { spec, record } = props;
  const lines = (record as { readonly lines?: readonly object[] }).lines;
  const columns = useMemo(() => [...spec.specs, ...(spec.computed ?? [])], [spec]);
  return (
    <Section title={spec.title} level={3}>
      <Stack>
        {lines === undefined || lines.length === 0 ? (
          <Text tone="muted">{t("shell.lines.none")}</Text>
        ) : (
          <Table aria-label={spec.title}>
            <TableHeader>
              <TableRow>
                {columns.map((field) => (
                  <TableHead key={field.name} numeric={isNumeric(field)}>
                    {field.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((line) => (
                <TableRow key={valueText((line as { readonly id?: unknown }).id)}>
                  {columns.map((field) => (
                    <TableCell key={field.name} numeric={isNumeric(field)}>
                      <RecordValue spec={field} record={line} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Totals specs={spec.totals ?? []} record={record} />
      </Stack>
    </Section>
  );
}
