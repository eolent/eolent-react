import { usePermission } from "@eolent/core/react";
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Button,
  Checkbox,
  Dialog,
  DialogFooter,
  FormField,
  Select,
  Stack,
  Text,
} from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAsk } from "./ask.tsx";
import { useChange } from "./data.tsx";
import { Fields, useValidation } from "./forms.tsx";
import type { FieldSpec, Values } from "./forms.tsx";
import { useT } from "./i18n.tsx";
import { useToast } from "./toast.tsx";

// Several records in one request (hub spec/many-rows.md): the choice of rows in a list page, the buttons Delete, Change and Restore with a question first, and the answer by record. What is shown is a convenience: the server
// alone decides who may, and does all of the records or none.

/** How many records one request names at most (the default limit of a deployment). */
const bulkLimit = 200;

/** A record of a request: its id and the version the person saw. */
export interface BulkItem {
  readonly id: string;
  readonly version: string;
}

/** One wrong record of a refused request. */
export interface BulkError {
  /** The place in the request, counted from 1. */
  readonly row: number;
  readonly id: string;
  readonly code: string;
  readonly field?: string | null | undefined;
  readonly detail?: string | null | undefined;
}

/** What the three operations answer. */
export interface BulkAnswer {
  readonly changed: number;
  readonly items: readonly { readonly id: string; readonly version?: string | null | undefined }[];
  readonly errors: readonly BulkError[];
  readonly errorsTruncated?: boolean | null | undefined;
}

/** What the caller may do with several records of one entity. */
export interface BulkAccess {
  readonly canDelete: boolean;
  readonly canChange: boolean;
  readonly canRestore: boolean;
}

/**
 * The permissions of the entity `Module.Plural` (`Notes.Notes`) for several records: each operation needs the permission for one record and the one for many (`Delete` and `DeleteMany`, `Update` and `ChangeMany`,
 * `Restore` and `DeleteMany`). `deletePermission` is the word of the delete permission where it is not `Delete`.
 */
export function useBulkAccess(prefix: string, deletePermission = "Delete"): BulkAccess {
  const remove = usePermission(`${prefix}.${deletePermission}`);
  const update = usePermission(`${prefix}.Update`);
  const restore = usePermission(`${prefix}.Restore`);
  const deleteMany = usePermission(`${prefix}.DeleteMany`);
  const changeMany = usePermission(`${prefix}.ChangeMany`);
  return useMemo(
    () => ({
      canDelete: remove && deleteMany,
      canChange: update && changeMany,
      canRestore: restore && deleteMany,
    }),
    [remove, update, restore, deleteMany, changeMany],
  );
}

/** The `bulk` of a list page: which records, who may, and the calls. An operation without its call is not offered. */
export interface BulkDescription<T extends object> {
  readonly access: BulkAccess;
  /** What names a row, for its checkbox and for the answer about it. */
  readonly nameOf: (row: T) => string;
  readonly versionOf: (row: T) => string;
  /** True in the _Deleted_ view: the only action is then Restore. */
  readonly deleted?: boolean;
  /** `POST .../actions/delete-many`. */
  readonly deleteMany?: (items: readonly BulkItem[]) => Promise<BulkAnswer>;
  /** `POST .../actions/restore-many`: for soft delete, also the _Undo_ of a delete. */
  readonly restoreMany?: (items: readonly BulkItem[]) => Promise<BulkAnswer>;
  /** `POST .../actions/change-many`: one field of `fields` gets one value in every chosen record; `value` is the text of the form, empty to clear. */
  readonly change?: {
    readonly fields: readonly FieldSpec[];
    readonly run: (items: readonly BulkItem[], name: string, value: string) => Promise<BulkAnswer>;
  };
}

/** What `useBulk` gives a list page. */
export interface Bulk<T extends object> {
  /** The column of checkboxes, to put first; undefined when the person may do nothing here. */
  readonly column: GridColumn<T> | undefined;
  /** Above the grid: _Select all_, the count and the buttons, and the answer of a refused request. */
  readonly bar: ReactNode;
  readonly dialogs: ReactNode;
}

interface Refusal {
  readonly total: number;
  readonly answer: BulkAnswer;
  readonly names: readonly string[];
}

interface State {
  readonly key: string;
  readonly chosen: ReadonlySet<string>;
  readonly refusal?: Refusal | undefined;
}

const none: ReadonlySet<string> = new Set();

/**
 * The choice of rows and the actions of a list page. `key` changes when the list shows something else (a filter, the sort, the _Deleted_ view): the choice then starts again. `reload` reads the list again.
 * Internal to the shell: a screen gives `bulk` to its list page.
 */
export function useBulk<T extends object>(
  description: BulkDescription<T> | undefined,
  rows: readonly T[],
  getRowId: (row: T) => string,
  key: string,
  reload: () => void,
): Bulk<T> {
  const t = useT();
  const toasts = useToast();
  const change = useChange();
  const [ask, asking] = useAsk();
  const [state, setState] = useState<State>({ key, chosen: none });
  const [changing, setChanging] = useState<readonly T[] | undefined>(undefined);
  const current = state.key === key ? state : { key, chosen: none };

  const access = description?.access;
  const deleted = description?.deleted === true;
  const canDelete = !deleted && access?.canDelete === true && description?.deleteMany !== undefined;
  const canChange = !deleted && access?.canChange === true && (description?.change?.fields.length ?? 0) > 0;
  const canRestore = deleted && access?.canRestore === true && description.restoreMany !== undefined;
  const offered = canDelete || canChange || canRestore;

  // A row that is no longer in the list is no longer chosen.
  const chosenRows = offered ? rows.filter((row) => current.chosen.has(getRowId(row))) : [];
  const count = chosenRows.length;
  const tooMany = count > bulkLimit;

  const choose = (chosen: ReadonlySet<string>): void => {
    setState({ key, chosen });
  };
  const itemsOf = (chosen: readonly T[]): BulkItem[] =>
    description === undefined
      ? []
      : chosen.map((row) => ({ id: getRowId(row), version: description.versionOf(row) }));

  const send = async (
    chosen: readonly T[],
    call: (items: readonly BulkItem[]) => Promise<BulkAnswer>,
    success: (answer: BulkAnswer) => void,
  ): Promise<void> => {
    const items = itemsOf(chosen);
    const names = description === undefined ? [] : chosen.map(description.nameOf);
    const answer = await change.run(() => call(items), { success: null, failure: "toast" });
    if (answer === undefined) {
      return;
    }
    if (answer.errors.length > 0) {
      // Nothing was done. The choice stays, so that the wrong ones can be left out; records that moved on are read again.
      setState({
        key,
        chosen: new Set(items.map((item) => item.id)),
        refusal: { total: items.length, answer, names },
      });
      if (answer.errors.some((e) => e.code === "Eolent.NotFound" || e.code === "Eolent.PreconditionFailed")) {
        reload();
      }
      return;
    }
    setState({ key, chosen: none });
    success(answer);
    reload();
  };

  const remove = (chosen: readonly T[]): void => {
    const soft = description?.restoreMany;
    ask(
      {
        title: t("shell.bulk.delete.title", { count: chosen.length }),
        detail: t(soft === undefined ? "shell.bulk.delete.hard" : "shell.bulk.delete.soft"),
        confirmLabel: t("shell.bulk.delete"),
        cancelLabel: t("shell.record.cancel"),
        destructive: true,
      },
      () => {
        if (description?.deleteMany === undefined) {
          return;
        }
        void send(chosen, description.deleteMany, (answer) => {
          const names = chosen.map(description.nameOf);
          // The Undo sends the versions of the deleted records. An answer without one of them cannot be undone here: the
          // server would refuse an empty version as if somebody else had changed the record.
          const items = answer.items.flatMap((item) =>
            item.version ? [{ id: item.id, version: item.version }] : [],
          );
          const undo =
            soft !== undefined && access?.canRestore === true && items.length === answer.items.length
              ? {
                  label: t("shell.deleted.undo"),
                  run: () => {
                    void change
                      .run(() => soft(items), { success: null, failure: "toast" })
                      .then((restored) => {
                        if (restored === undefined) {
                          return;
                        }
                        if (restored.errors.length > 0) {
                          setState({
                            key,
                            chosen: none,
                            refusal: { total: items.length, answer: restored, names },
                          });
                        } else {
                          toasts.notify(t("shell.deleted.restored"));
                        }
                        reload();
                      });
                  },
                }
              : undefined;
          toasts.notify(t("shell.bulk.delete.done", { count: answer.changed }), "success", undo);
        });
      },
    );
  };

  const restore = (chosen: readonly T[]): void => {
    ask(
      {
        title: t("shell.bulk.restore.title", { count: chosen.length }),
        detail: t("shell.bulk.allOrNone"),
        confirmLabel: t("shell.deleted.restore"),
        cancelLabel: t("shell.record.cancel"),
      },
      () => {
        if (description?.restoreMany === undefined) {
          return;
        }
        void send(chosen, description.restoreMany, (answer) => {
          toasts.notify(t("shell.bulk.restore.done", { count: answer.changed }));
        });
      },
    );
  };

  const apply = (chosen: readonly T[], spec: FieldSpec, value: string): void => {
    setChanging(undefined);
    ask(
      {
        title: t("shell.bulk.change.ask", { count: chosen.length }),
        detail: t(value === "" ? "shell.bulk.change.clear" : "shell.bulk.change.set", { field: spec.label }),
        confirmLabel: t("shell.bulk.change.apply", { count: chosen.length }),
        cancelLabel: t("shell.record.cancel"),
      },
      () => {
        const run = description?.change?.run;
        if (run === undefined) {
          return;
        }
        void send(
          chosen,
          (items) => run(items, spec.name, value),
          (answer) => {
            toasts.notify(t("shell.bulk.change.done", { count: answer.changed }));
          },
        );
      },
    );
  };

  const nameOf = description?.nameOf;
  const chosenIds = current.chosen;
  const column = useMemo<GridColumn<T> | undefined>(
    () =>
      offered && nameOf !== undefined
        ? {
            id: "bulkSelect",
            header: t("shell.bulk.select"),
            hideable: false,
            cell: (row) => (
              <Checkbox
                aria-label={t("shell.bulk.selectRow", { name: nameOf(row) })}
                checked={chosenIds.has(getRowId(row))}
                onChange={(event) => {
                  const next = new Set(chosenIds);
                  if (event.target.checked) {
                    next.add(getRowId(row));
                  } else {
                    next.delete(getRowId(row));
                  }
                  setState({ key, chosen: next });
                }}
              />
            ),
          }
        : undefined,
    [offered, nameOf, chosenIds, getRowId, key, t],
  );

  const refusal = offered ? current.refusal : undefined;
  const bar = offered ? (
    <Stack gap="sm">
      <div role="group" aria-label={t("shell.bulk.group")}>
        <Stack direction="horizontal" gap="sm" align="center" wrap>
          <Button
            variant="outline"
            size="sm"
            disabled={rows.length === 0}
            onClick={() => {
              choose(new Set(rows.slice(0, bulkLimit).map(getRowId)));
            }}
          >
            {t("shell.bulk.selectAll")}
          </Button>
          {count === 0 ? null : (
            <>
              <Text size="base">{t("shell.bulk.selected", { count })}</Text>
              {canChange ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={change.pending || tooMany}
                  onClick={() => {
                    setChanging(chosenRows);
                  }}
                >
                  {t("shell.bulk.change")}
                </Button>
              ) : null}
              {canDelete ? (
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={change.pending || tooMany}
                  onClick={() => {
                    remove(chosenRows);
                  }}
                >
                  {t("shell.bulk.delete")}
                </Button>
              ) : null}
              {canRestore ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={change.pending || tooMany}
                  onClick={() => {
                    restore(chosenRows);
                  }}
                >
                  {t("shell.deleted.restore")}
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  choose(none);
                }}
              >
                {t("shell.bulk.clear")}
              </Button>
            </>
          )}
        </Stack>
      </div>
      {tooMany ? (
        <Text size="base" tone="muted">
          {t("shell.bulk.tooMany", { limit: bulkLimit })}
        </Text>
      ) : null}
      {refusal === undefined ? null : (
        <BulkRefusal
          refusal={refusal}
          fields={description?.change?.fields ?? []}
          onDeselect={() => {
            const wrong = new Set(refusal.answer.errors.map((e) => e.id));
            choose(new Set([...current.chosen].filter((id) => !wrong.has(id))));
          }}
          onDismiss={() => {
            choose(current.chosen);
          }}
        />
      )}
    </Stack>
  ) : null;

  const dialogs = (
    <>
      {asking}
      {changing === undefined || description?.change === undefined ? null : (
        <BulkChangeDialog
          fields={description.change.fields}
          count={changing.length}
          onClose={() => {
            setChanging(undefined);
          }}
          onApply={(spec, value) => {
            apply(changing, spec, value);
          }}
        />
      )}
    </>
  );
  return { column, bar, dialogs };
}

/** The answer of a refused request: every wrong record by its name, with why. */
function BulkRefusal(props: {
  readonly refusal: Refusal;
  readonly fields: readonly FieldSpec[];
  readonly onDeselect: () => void;
  readonly onDismiss: () => void;
}): ReactNode {
  const t = useT();
  const { total, answer, names } = props.refusal;
  const reason = (error: BulkError): string => {
    const field = props.fields.find((spec) => spec.name === error.field)?.label;
    const text =
      error.code === "Eolent.NotFound"
        ? t("shell.bulk.error.notFound")
        : error.code === "Eolent.PreconditionFailed"
          ? t("shell.bulk.error.stale")
          : (error.detail ?? t("shell.bulk.error.refused", { code: error.code }));
    return field === undefined ? text : `${field}: ${text}`;
  };
  const wrong = new Set(answer.errors.map((e) => e.id)).size;
  // An item of a refused request does not say whether it is a warning (nothing is confirmed in bulk, hub spec/warnings.md section 6), so
  // the advice, worded for any refusal, is given for every refusal by a rule of the application.
  const byRule = answer.errors.some((e) => !e.code.startsWith("Eolent."));
  return (
    <Alert variant="destructive">
      <AlertTitle>{t("shell.bulk.refused.title")}</AlertTitle>
      <AlertDescription>
        {t("shell.bulk.refused.detail", { count: wrong, total })}
        <ul>
          {answer.errors.map((error) => (
            <li key={`${String(error.row)} ${error.code} ${error.field ?? ""}`}>
              {names[error.row - 1] ?? error.id}: {reason(error)}
            </li>
          ))}
        </ul>
        {answer.errorsTruncated === true ? <Text size="base">{t("shell.bulk.refused.more")}</Text> : null}
        {byRule ? <Text size="base">{t("shell.bulk.refused.ownPage")}</Text> : null}
      </AlertDescription>
      <AlertActions>
        <Stack direction="horizontal" gap="sm">
          <Button variant="outline" size="sm" onClick={props.onDeselect}>
            {t("shell.bulk.refused.deselect")}
          </Button>
          <Button variant="ghost" size="sm" onClick={props.onDismiss}>
            {t("shell.bulk.refused.dismiss")}
          </Button>
        </Stack>
      </AlertActions>
    </Alert>
  );
}

/** What the value starts with: a checkbox says yes or no and never "clear", so it starts at no. */
const startOf = (spec: FieldSpec | undefined): Values =>
  spec?.type === "checkbox" ? { [spec.name]: "false" } : {};

/** Which field, and its new value; the question before the change follows. */
function BulkChangeDialog(props: {
  readonly fields: readonly FieldSpec[];
  readonly count: number;
  readonly onClose: () => void;
  readonly onApply: (spec: FieldSpec, value: string) => void;
}): ReactNode {
  const t = useT();
  const [name, setName] = useState(props.fields[0]?.name ?? "");
  const [values, setValues] = useState<Values>(() => startOf(props.fields[0]));
  const spec = props.fields.find((field) => field.name === name);
  const specs = useMemo(() => (spec === undefined ? [] : [{ ...spec, formOnly: true }]), [spec]);
  const validation = useValidation(specs);
  return (
    <Dialog open title={t("shell.bulk.change.title", { count: props.count })} onClose={props.onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (spec !== undefined && validation.check(values)) {
            props.onApply(spec, values[spec.name] ?? "");
          }
        }}
      >
        <Stack>
          <FormField htmlFor="bulk-field" label={t("shell.bulk.change.field")}>
            <Select
              id="bulk-field"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setValues(startOf(props.fields.find((field) => field.name === event.target.value)));
                validation.clear();
              }}
            >
              {props.fields.map((field) => (
                <option key={field.name} value={field.name}>
                  {field.label}
                </option>
              ))}
            </Select>
          </FormField>
          <Fields
            key={name}
            prefix="bulk-value"
            specs={specs}
            values={values}
            errors={validation.errors}
            onChange={(field, value) => {
              setValues({ [field]: value });
              validation.edit(field, { [field]: value });
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={props.onClose}>
              {t("shell.record.cancel")}
            </Button>
            <Button type="submit">{t("shell.bulk.change.apply", { count: props.count })}</Button>
          </DialogFooter>
        </Stack>
      </form>
    </Dialog>
  );
}
