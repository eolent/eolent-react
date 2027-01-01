import type { Problem } from "@eolent/api-client";
import { usePermission } from "@eolent/core/react";
import { Button, Inline, Section, Spinner, Stack, Text, Toolbar } from "@eolent/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useAsk } from "./ask.tsx";
import { newIdempotencyKey, problemOf, useChange, useResource } from "./data.tsx";
import type { ChangeState } from "./data.tsx";
import {
  Fields,
  RecordFields,
  RecordValue,
  StaleNotice,
  jsonText,
  patchBody,
  useValidation,
} from "./forms.tsx";
import { errorWithin } from "./field-errors.ts";
import type { FieldSpec, Values } from "./forms.tsx";
import { useT } from "./i18n.tsx";
import { ErrorBoundary, ProblemAlert } from "./problem.tsx";
import { itemDetails, shownByField } from "./warnings.tsx";
import { LinesTable, LinesView, submitOnModEnter, useLines } from "./lines.tsx";
import type { LineDraft, LinesSpec, LinesState } from "./lines.tsx";
import { useToast, useToastsShown } from "./toast.tsx";
import { useUnsavedChanges } from "./unsaved.tsx";

/**
 * The way back from a removal (soft delete, hub ADR 0039): after the removal succeeded, a caller who holds `permission` gets a toast with a button (_Undo_) for `toastActionDuration`; the button runs `run`, then the list is read again.
 * A caller who does not hold it gets the plain removal, with the question `ask` has.
 */
export interface RecordUndo<R> {
  /** The permission that undoes the removal (`Module.Plural.Restore`); without it the toast has no button and the removal asks first. */
  readonly permission: string;
  /** The button's text, already localized. */
  readonly label: string;
  /** The call that takes the removal back (restore). */
  readonly run: (record: R) => Promise<unknown>;
  /** The toast after the undo succeeded (already localized); the shell's _Restored_ when left out, `null` shows none. */
  readonly success?: string | null;
}

/** One action of a record in the header of a `RecordSection` (_Deploy_, _Run now_), or its destructive action (`remove`). */
export interface RecordAction<R> {
  readonly id: string;
  /** The button's text, already localized. */
  readonly label: string;
  /** The call. It runs through `useChange`, so one runs at a time and a second press sends nothing. The idempotency key belongs to this action: the same for a retry after a failure, a new one after a success (the next press is a new intention). */
  readonly run: (record: R, idempotencyKey: string) => Promise<unknown>;
  /** The permission the action needs; without it the button is not shown. Left out, the action is shown to whoever sees the record. */
  readonly permission?: string;
  /** Whether the record offers the action now (a job that `canBeStarted`); shown always when left out. */
  readonly shown?: (record: R) => boolean;
  /** A question before the action (a removal that cannot be taken back must ask, unless its toast offers _Undo_); the cancel text is the shell's. A function builds it from the loaded record (to name it in the title). */
  readonly ask?: RecordAsk | ((record: R) => RecordAsk);
  /** The toast after a success (already localized); `null` shows none; the shell's _Saved_ when left out. */
  readonly success?: string | null;
  /** What to do with the result after a success (show a secret the call returned once), besides the reload. */
  readonly then?: (result: unknown, record: R) => void;
  /** For the `remove` action of a soft-deletable entity: the _Undo_ of its toast. A caller who may undo is not asked first; one who may not is asked (`ask`) as before. */
  readonly undo?: RecordUndo<R>;
}

/** How a `RecordSection` edits its record. */
export interface RecordUpdate<R> {
  /** The update permission: _Edit_ is shown only to whoever holds it. */
  readonly permission: string;
  /** Whether this record can be edited (a built-in role cannot); always when left out. */
  readonly shown?: (record: R) => boolean;
  /**
   * Saves the merge patch of the changed fields: only the fields that differ from the loaded record, as trimmed text, an emptied one as `null`; a `readOnly` field is never in it and an empty `secret` is never sent. Convert numbers and
   * booleans before sending (`numberOrNull`, `booleanOrNull`) and send `If-Match` with `ifMatch(record)`.
   *
   * Of a record with `lines`, `changes` may be empty and `lines` is the whole set of lines, given only when a line was added, changed or removed (left out, the lines stay as they are).
   */
  readonly save: (
    record: R,
    changes: Readonly<Record<string, string | null>>,
    lines?: readonly LineDraft[],
  ) => Promise<unknown>;
  /** The text values of the form for the record, when the default (a text as it is, a number or a boolean as its text, anything else and every `secret` empty) does not fit (a list edited one entry per line). */
  readonly valuesOf?: (record: R) => Values;
}

/** The lines of a record, saved together with it: shown under its fields, and edited in its form when it has `update`. The record read has them as `lines`, in their order. */
export interface RecordLines<R> extends LinesSpec {
  /** Asks what the record would become with the typed fields and lines (the preview operation); nothing is written. Left out where the server computes nothing. */
  readonly preview?: (
    record: R,
    values: Values,
    lines: readonly LineDraft[],
    signal: AbortSignal,
  ) => Promise<object>;
}

/** A related part of a record under its fields (the deliveries of a subscription, the roles of a user): its own section, permission, loading and problem. */
export interface RelatedPart<R> {
  readonly id: string;
  /** The heading of the part's section. Left out when the content is a `Section level={3}` of its own (a component that is also used elsewhere): it is then not framed twice. */
  readonly title?: ReactNode;
  /** The read permission of what the part lists; a part whose permission is not held is not rendered and sends no request. */
  readonly permission: string;
  /** The part's content: a component that loads what it shows and shows its own problem. It calls `changed` after a call that changed the record itself (a role given to a user): the record is read again and `onChanged` is called. Not rendered while the form is open, and a call that ends after the form opened does not replace what was typed. */
  readonly render: (record: R, changed: () => void) => ReactNode;
}

/** The props of `RecordSection`. */
export interface RecordSectionProps<R extends object> {
  /** Reads the record. The page keys the section by the record's id (`key={id}`), so another record mounts a new section; this function is taken once per mount. */
  readonly load: (signal: AbortSignal) => Promise<R>;
  /** The record's name in the header (an `h2`, the region's name). */
  readonly title: (record: R) => ReactNode;
  /** The fields of the record, for the read view and the form (`FieldSpec` with its read side). A function builds them from the loaded record, when the record decides which fields it has or how one is shown (the actor of an audit entry, a user or a system); keep its identity stable (`useCallback`). */
  readonly fields: readonly FieldSpec[] | ((record: R) => readonly FieldSpec[]);
  /** The field of `fields` that is the record's state: shown as a badge beside the name (from the same property as the list's state column), not among the fields of the read view; the form still has it unless it is `readOnly`. */
  readonly stateField?: string;
  /** The record's own actions, first in the header. */
  readonly actions?: readonly RecordAction<R>[];
  /** How the record is edited; without it there is no _Edit_ and never an input. */
  readonly update?: RecordUpdate<R>;
  /** The destructive action (_Delete_, _Remove_), after _Edit_ in the destructive variant. After a success the record is not read again: `onRemoved` is called. */
  readonly remove?: RecordAction<R>;
  /** The lines of the record, saved with it. */
  readonly lines?: RecordLines<R>;
  /** Related parts under the fields. */
  readonly related?: readonly RelatedPart<R>[];
  /** Whether the record is in a state that moves on its own (a deployment, a job run): it is then read again every `interval` milliseconds, except while the form is open. */
  readonly moving?: (record: R) => boolean;
  /** Milliseconds between the timed reads; 3000 unless given. */
  readonly interval?: number;
  /** Called after every change the section makes and after a timed read in which the record changed (its `version`), so the page reloads its list. */
  readonly onChanged?: () => void;
  /** Called after `remove` succeeded (the page closes the record). */
  readonly onRemoved?: () => void;
  /**
   * What to show instead of the problem when the first read answers `404` (a record that is deleted and can still be restored: `DeletedRecordNotice`); given the problem, to show it when there is nothing better, and a function that reads
   * the record again (after a restore). Left out, a `404` is the plain problem like any other.
   */
  readonly notFound?: (problem: Problem, reload: () => void) => ReactNode;
  /** True when another application writes the same data (an imported entity): the section says that its changes are not shown until the record is loaded again. */
  readonly externalChanges?: boolean;
  /** _Close_, last in the header; not shown when left out. */
  readonly onClose?: () => void;
}

function versionOf(record: object | undefined): unknown {
  return (record as { readonly version?: unknown } | undefined)?.version;
}

function keyOf(version: unknown): string {
  return typeof version === "string" || typeof version === "number" ? String(version) : "";
}

function defaultValues(record: object, fields: readonly FieldSpec[]): Values {
  const source = record as Readonly<Record<string, unknown>>;
  return Object.fromEntries(
    fields.map((spec) => {
      const value = source[spec.name];
      const text =
        spec.secret === true
          ? ""
          : spec.type === "json"
            ? jsonText(value)
            : typeof value === "string"
              ? value
              : typeof value === "number" || typeof value === "boolean"
                ? value.toString()
                : "";
      return [spec.name, text];
    }),
  );
}

/**
 * The open record of a list page (plan `docs/plans/record-page.md`): a section named by the record's name, its state as a badge beside it, then in a fixed order its own actions, _Edit_, the destructive action and _Close_; the fields as a read view
 * (`RecordFields`), which _Edit_ turns into a form in place; the related parts under them. Drawn only with the parts of the `@eolent/ui` contract.
 */
/** The question before a record action. */
export interface RecordAsk {
  readonly title: string;
  readonly detail: ReactNode;
  readonly confirmLabel: string;
}

export function RecordSection<R extends object>(props: RecordSectionProps<R>): ReactNode {
  const t = useT();
  const { load, onChanged, moving, interval = 3000 } = props;
  // Taken once per mount: the page keys the section by the record's id.
  const loadOnce = useRef(load).current;
  const { result, reload } = useResource(loadOnce, [loadOnce]);
  const change = useChange();
  // The record the open form edits (undefined: no form is open). A read that answers while it is open (a timed one, one a related part asked for) does not replace it, so what was typed stays; a save of it then meets the stale notice.
  const [edited, setEdited] = useState<R | undefined>(undefined);
  const editing = edited !== undefined;
  // The last record read: a timed read that fails keeps it on screen under a notice; only a failed first read replaces the view.
  const [lastGood, setLastGood] = useState<R | undefined>(undefined);
  if (result.state === "done" && result.value !== lastGood) {
    setLastGood(result.value);
  }
  // Only the reload the person asks for in the stale notice gives the form a new record: the first read that answers after the one known then.
  const [reloadedFrom, setReloadedFrom] = useState<unknown>(undefined);
  if (reloadedFrom !== undefined && result !== reloadedFrom && result.state === "done") {
    setReloadedFrom(undefined);
    if (editing) {
      setEdited(result.value);
    }
  }
  const latest = result.state === "done" ? result.value : result.state === "failed" ? lastGood : undefined;
  const record = edited ?? latest;

  // A record in a moving state is read again on a timer, paused while the form or the stale notice is open.
  const timed = useRef(false);
  const seen = useRef<unknown>(undefined);
  const isMoving = record !== undefined && moving?.(record) === true;
  const paused = editing || change.stale;
  useEffect(() => {
    if (!isMoving || paused) {
      return;
    }
    const timer = setTimeout(() => {
      timed.current = true;
      reload();
    }, interval);
    return () => {
      clearTimeout(timer);
    };
  }, [isMoving, paused, interval, reload, result]);
  // Of the record last read, not of the one an open form holds: a timed read that ends under the form still reaches the list.
  const version = versionOf(latest);
  useEffect(() => {
    if (result.state !== "done") {
      return;
    }
    if (timed.current && seen.current !== undefined && seen.current !== version) {
      onChanged?.();
    }
    timed.current = false;
    seen.current = version;
  }, [result, version, onChanged]);

  const changed = useCallback(() => {
    reload();
    onChanged?.();
  }, [reload, onChanged]);

  if (record === undefined) {
    if (result.state === "failed" && result.problem.status === 404 && props.notFound !== undefined) {
      return props.notFound(result.problem, reload);
    }
    return result.state === "failed" ? (
      <ProblemAlert problem={result.problem} onRetry={reload} />
    ) : (
      <Spinner label={t("shell.loading")} />
    );
  }
  return (
    <RecordView
      {...props}
      problem={result.state === "failed" ? result.problem : undefined}
      record={record}
      change={change}
      editing={editing}
      setEditing={(open) => {
        setReloadedFrom(undefined);
        setEdited(open ? record : undefined);
      }}
      onReload={reload}
      onReloadForm={() => {
        setReloadedFrom(result);
        reload();
      }}
      onDone={changed}
    />
  );
}

function RecordView<R extends object>(
  props: RecordSectionProps<R> & {
    readonly record: R;
    /** Why the last timed read failed; the record shown is the one read before it. */
    readonly problem: Problem | undefined;
    readonly change: ChangeState;
    readonly editing: boolean;
    readonly setEditing: (editing: boolean) => void;
    readonly onReload: () => void;
    readonly onReloadForm: () => void;
    readonly onDone: () => void;
  },
): ReactNode {
  const t = useT();
  const { record, change, editing, setEditing, update, stateField, fields: described } = props;
  const [ask, asking] = useAsk();
  const toasts = useToast();
  const undoing = useRef(false);
  // Whether the removal can be taken back by this caller: then its toast offers _Undo_ and nothing is asked first.
  // ... and only where a toast can show the button (under the shell; a section rendered alone asks as any other removal).
  const toastShown = useToastsShown();
  const mayUndo = usePermission(props.remove?.undo?.permission ?? "") && toastShown;
  const fields = useMemo(
    () => (typeof described === "function" ? described(record) : described),
    [described, record],
  );
  const stateSpec = stateField === undefined ? undefined : fields.find((spec) => spec.name === stateField);
  // The badge in the header shows the state already: the form has it only when it can be changed there.
  const formFields = useMemo(
    () => fields.filter((spec) => spec.name !== stateField || spec.readOnly !== true),
    [fields, stateField],
  );
  const readFields = useMemo(() => fields.filter((spec) => spec.name !== stateField), [fields, stateField]);

  // One idempotency key per action, until it succeeds.
  const keys = useRef(new Map<string, string>());
  const runAction = (action: RecordAction<R>, removal: boolean): void => {
    const go = (): void => {
      const key = keys.current.get(action.id) ?? newIdempotencyKey();
      keys.current.set(action.id, key);
      const call = async (): Promise<unknown> => {
        const value = await action.run(record, key);
        keys.current.delete(action.id);
        return value;
      };
      // The button rides on the success toast: with no toast (`success: null`) the removal asks as any other.
      const undo = removal && mayUndo && action.success !== null ? action.undo : undefined;
      void change
        .run(call, {
          failure: "toast",
          ...(action.success === undefined ? {} : { success: action.success }),
          ...(undo === undefined
            ? {}
            : {
                undo: {
                  label: undo.label,
                  run: () => {
                    // One press is one restore: the toast closes on the press, but a second click before it is gone must not send a second call.
                    if (undoing.current) {
                      return;
                    }
                    undoing.current = true;
                    // The page may have closed the record by now: the toast, not this section, reports the outcome.
                    undo.run(record).then(
                      () => {
                        undoing.current = false;
                        if (undo.success !== null) {
                          toasts.notify(undo.success ?? t("shell.deleted.restored"));
                        }
                        props.onChanged?.();
                      },
                      (error: unknown) => {
                        undoing.current = false;
                        toasts.problem(problemOf(error));
                      },
                    );
                  },
                },
              }),
        })
        .then((value) => {
          if (value === undefined) {
            return;
          }
          action.then?.(value, record);
          if (removal) {
            props.onChanged?.();
            props.onRemoved?.();
          } else {
            props.onDone();
          }
        });
    };
    if (
      action.ask === undefined ||
      (removal && mayUndo && action.success !== null && action.undo !== undefined)
    ) {
      go();
      return;
    }
    const question = typeof action.ask === "function" ? action.ask(record) : action.ask;
    ask({ ...question, cancelLabel: t("shell.record.cancel"), destructive: removal }, go);
  };

  const button = (action: RecordAction<R>, removal: boolean): ReactNode => {
    if (action.shown !== undefined && !action.shown(record)) {
      return null;
    }
    const node = (
      <Button
        variant={removal ? "destructive" : "outline"}
        size="sm"
        // An action reads the record again, which would replace what is typed in the open form.
        disabled={change.pending || editing}
        onClick={() => {
          runAction(action, removal);
        }}
      >
        {action.label}
      </Button>
    );
    return action.permission === undefined ? (
      <span key={action.id}>{node}</span>
    ) : (
      <Guarded key={action.id} permission={action.permission}>
        {node}
      </Guarded>
    );
  };

  const header = (
    <Inline gap="sm" wrap>
      {(props.actions ?? []).map((action) => button(action, false))}
      {update === undefined || editing || update.shown?.(record) === false ? null : (
        <Guarded permission={update.permission}>
          <Button
            variant="outline"
            size="sm"
            disabled={change.pending}
            onClick={() => {
              change.clear();
              setEditing(true);
            }}
          >
            {t("shell.record.edit")}
          </Button>
        </Guarded>
      )}
      {props.remove === undefined ? null : button(props.remove, true)}
      {props.onClose === undefined ? null : (
        <Button variant="ghost" size="sm" onClick={props.onClose}>
          {t("shell.record.close")}
        </Button>
      )}
    </Inline>
  );

  return (
    <Section
      title={
        <>
          {props.title(record)}
          {stateSpec === undefined ? null : (
            <>
              {" "}
              <RecordValue spec={stateSpec} record={record} />
            </>
          )}
        </>
      }
      actions={header}
    >
      {asking}
      {props.externalChanges === true ? (
        <Text size="base" tone="muted">
          {t("shell.record.externalChanges")}
        </Text>
      ) : null}
      {props.problem === undefined ? null : <ProblemAlert problem={props.problem} onRetry={props.onReload} />}
      {editing && update !== undefined ? (
        <RecordForm
          // A new version (loaded after a 412) starts the form again from it; the same version keeps what was typed.
          key={keyOf(versionOf(record))}
          fields={formFields}
          record={record}
          update={update}
          lines={props.lines}
          change={change}
          onReload={props.onReloadForm}
          onSaved={() => {
            setEditing(false);
            props.onDone();
          }}
          onCancel={() => {
            change.clear();
            setEditing(false);
          }}
        />
      ) : (
        <Stack>
          {change.problem === undefined ? null : <ProblemAlert problem={change.problem} allItems />}
          <RecordFields specs={readFields} record={record} />
          {props.lines === undefined ? null : <LinesView spec={props.lines} record={record} />}
        </Stack>
      )}
      {editing
        ? null
        : (props.related ?? []).map((part) => (
            <Related key={part.id} part={part} record={record} onChanged={props.onDone} />
          ))}
    </Section>
  );
}

function Guarded(props: { readonly permission: string; readonly children?: ReactNode }): ReactNode {
  return usePermission(props.permission) ? props.children : null;
}

function Related<R>(props: {
  readonly part: RelatedPart<R>;
  readonly record: R;
  readonly onChanged: () => void;
}): ReactNode {
  const allowed = usePermission(props.part.permission);
  if (!allowed) {
    return null;
  }
  const content = <ErrorBoundary>{props.part.render(props.record, props.onChanged)}</ErrorBoundary>;
  return props.part.title === undefined ? (
    content
  ) : (
    <Section level={3} title={props.part.title}>
      {content}
    </Section>
  );
}

function RecordForm<R extends object>(props: {
  readonly fields: readonly FieldSpec[];
  readonly record: R;
  readonly update: RecordUpdate<R>;
  readonly lines: RecordLines<R> | undefined;
  readonly change: ChangeState;
  readonly onReload: () => void;
  readonly onSaved: () => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const { fields, record, update, change } = props;
  const [ask, asking] = useAsk();
  const original = useMemo(
    () => update.valuesOf?.(record) ?? defaultValues(record, fields),
    [update, record, fields],
  );
  const [values, setValues] = useState<Values>(original);
  const editable = useMemo(() => fields.filter((spec) => spec.readOnly !== true), [fields]);
  const names = useMemo(() => editable.map((spec) => spec.name), [editable]);
  const validation = useValidation(editable);
  const changes = patchBody(values, original, names);
  const lines = useLines(props.lines ?? noLines, (record as { readonly lines?: readonly object[] }).lines);
  const linesChanged = props.lines !== undefined && lines.dirty;
  const dirty = Object.keys(changes).length > 0 || linesChanged;
  useUnsavedChanges(dirty);
  // The backend may name a part of a field (`/eventTypes/0`): the message shows at the field.
  const errors: Record<string, string> = { ...validation.errors };
  for (const spec of fields) {
    const own = change.fields[spec.name] ?? errorWithin(spec.name, change.fields)?.[1];
    if (own !== undefined) {
      errors[spec.name] = own;
    }
  }
  const rendered = [...fields.map((spec) => spec.name), ...(props.lines === undefined ? [] : ["lines"])];
  const refused = Object.keys(change.fields);
  return (
    <form
      noValidate
      {...(props.lines === undefined ? {} : { onKeyDown: submitOnModEnter })}
      onSubmit={(event) => {
        event.preventDefault();
        if (!dirty) {
          return;
        }
        // Both are checked, so every wrong field and line is marked at once.
        const valid = validation.check(values, Object.keys(changes));
        const sent = linesChanged ? lines.check() : undefined;
        if (!valid || (linesChanged && sent === undefined)) {
          return;
        }
        void change
          .run(() => (sent === undefined ? update.save(record, changes) : update.save(record, changes, sent)))
          .then((saved) => {
            if (saved !== undefined) {
              props.onSaved();
            }
          });
      }}
    >
      <Stack>
        {asking}
        <Fields
          prefix="record"
          columns={2}
          specs={fields}
          values={values}
          record={record}
          errors={errors}
          disabled={change.pending}
          onChange={(name, value) => {
            const next = { ...values, [name]: value };
            setValues(next);
            validation.edit(name, next);
          }}
        />
        {props.lines === undefined ? null : (
          <RecordLinesEditor
            part={props.lines}
            lines={lines}
            record={record}
            values={values}
            errors={change.fields}
            disabled={change.pending}
            focusErrors={Object.keys(errors).length === 0}
          />
        )}
        <StaleNotice
          stale={change.stale}
          title={t("shell.record.stale.title")}
          detail={t("shell.record.stale.detail")}
          reloadLabel={t("shell.record.stale.reload")}
          onReload={() => {
            // Loading the current version discards what was typed, so it asks first; until then nothing reads the record again.
            ask(
              {
                title: t("shell.record.discard.title"),
                detail: t("shell.record.discard.detail"),
                confirmLabel: t("shell.record.discard.confirm"),
                cancelLabel: t("shell.record.cancel"),
                destructive: true,
              },
              () => {
                change.clear();
                props.onReload();
              },
            );
          }}
        />
        {change.problem === undefined ||
        change.stale ||
        // A refusal that only the form's fields explain needs no alert; an item that no field shows does.
        (refused.length > 0 &&
          refused.every((field) => shownByField(field, rendered)) &&
          itemDetails(change.problem, "withoutField", rendered).length === 0) ? null : (
          <ProblemAlert problem={change.problem} shownFields={rendered} />
        )}
        <Toolbar>
          <Button type="submit" disabled={change.pending || !dirty}>
            {t("shell.record.save")}
          </Button>
          <Button type="button" variant="outline" disabled={change.pending} onClick={props.onCancel}>
            {t("shell.record.cancel")}
          </Button>
        </Toolbar>
      </Stack>
    </form>
  );
}

// What a form without lines gives the hook of the lines, which is always called.
const noLines: LinesSpec = { title: "", specs: [] };

function RecordLinesEditor<R extends object>(props: {
  readonly part: RecordLines<R>;
  readonly lines: LinesState;
  readonly record: R;
  readonly values: Values;
  readonly errors: Readonly<Record<string, string>>;
  readonly disabled: boolean;
  readonly focusErrors: boolean;
}): ReactNode {
  const { part, record, values } = props;
  const preview = part.preview;
  return (
    <LinesTable
      lines={props.lines}
      prefix="record"
      record={record}
      head={JSON.stringify(values)}
      errors={props.errors}
      disabled={props.disabled}
      focusErrors={props.focusErrors}
      {...(preview === undefined
        ? {}
        : { preview: (drafts, signal) => preview(record, values, drafts, signal) })}
    />
  );
}
