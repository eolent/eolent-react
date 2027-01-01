import type { ReactNode } from "react";
import {
  createContext,
  Fragment,
  use,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Checkbox,
  Code,
  CodeBlock,
  Columns,
  Detail,
  DetailList,
  DialogFooter,
  FormField,
  Inline,
  Input,
  Link,
  Listbox,
  ListboxOption,
  Popover,
  Section,
  Select,
  Stack,
  Text,
  Textarea,
} from "@eolent/ui";
import { useResource } from "./data.tsx";
import { useCulture, useDate, useDateTime, useT } from "./i18n.tsx";
import { errorWithin } from "./field-errors.ts";
import { jsonProblem, jsonText } from "./json-field.ts";
import { RecordLink } from "./router.tsx";
import type { Translator } from "./translator.ts";
import { ProblemAlert, useCopy } from "./problem.tsx";

/**
 * One field of a form: its name is the property of the request body and the key of the message `parties.field.<name>` unless a label is given. The value of every field is text: a `checkbox` holds `"true"` or
 * `"false"` (empty is unset: it shows as unchecked and `booleanOrNull` turns it into `null`, so a form for a create starts a checkbox at `"false"` when the API wants a boolean, as the generated screens do; a change sends only the fields the user touched), a `datetime` the value of a `datetime-local` input (`2026-11-26T10:30`).
 */
export interface FieldSpecBase {
  readonly name: string;
  readonly label: string;
  /**
   * `json` is a JSON field (hub spec/api-conventions.md, "JSON fields"): the form edits it as text in a fixed-width box and refuses what is not a JSON object before it is sent (`jsonOrNull` makes the value of the request from it, `jsonText` the text from a record's value), and the read view shows it formatted in a `CodeBlock`. `maxLength` counts the characters without white space. No list has a column for it.
   *
   * `decimal` and `integer` are text boxes for numbers: a numeric keyboard on a phone, right-aligned digits; what is typed is still sent as text for the backend to judge.
   */
  readonly type?:
    | "text"
    | "email"
    | "textarea"
    | "json"
    | "select"
    | "date"
    | "datetime"
    | "decimal"
    | "integer"
    | "checkbox";
  /** For a `select`: its choices. The read view (`RecordFields`) shows the label of the value too, for any display kind but `secret`. */
  readonly options?: readonly { readonly value: string; readonly label: string }[];
  /** For a text field: values to suggest while typing (a country, a currency), shown by the browser as a list that narrows with the typing. The field stays free text, so any other value is still sent and the backend judges it. */
  readonly suggestions?: readonly { readonly value: string; readonly label: string }[];
  /** Shown under the input; in the read view only for a `readOnly` field, which has no input (why a value matters, what to do with it). */
  readonly help?: string | undefined;
  readonly required?: boolean;
  /** For a text field: the longest value, counted in UTF-16 code units like the backend's `MaximumLength` (an emoji counts two), so a value the client accepts is not refused by the server for its length. */
  readonly maxLength?: number;
  /** For a value shown as a `number`: at least this many decimal places are written (with 2, an amount of 207.9 reads 207.90); a value with more keeps them all. */
  readonly decimals?: number;
  /** `false` for a value shown as a `number` that is a number people use (an order number, a year): it is written without the culture's grouping (1238, not 1,238). */
  readonly grouping?: boolean;
  /** A format the value must have: `guid` is the textual form of a UUID. The types `email`, `integer` and `decimal` have their own formats. */
  readonly format?: "guid";
  /** In a form of two columns, and in the read view, the field takes the whole row (a textarea always does). */
  readonly wide?: boolean;
  /**
   * The title, already localized, of the group the field is in: `Fields` and `RecordFields` show the fields of one title together in a section under it, after the fields without a group, the groups in the order their first fields come in.
   * Specs without a group look as they always did.
   */
  readonly group?: string;
  /** Shown in the read view and in the form, never an input: `Fields` shows its value as text and validation skips it. It must not be sent: leave it out of the names given to `createBody` and `patchBody` (`RecordSection` does). */
  readonly readOnly?: boolean;
  /** An input of the form that the read view does not show (a field that only matters while editing). */
  readonly formOnly?: boolean;
  /**
   * A value that is never shown back. The read view shows only whether it is set, read from the boolean property `setField` names (such as `hasSecret`; the record never holds the value itself) and _Not set_ without one; it never reads the property of
   * the field. In `Fields` it is a password box (`autocomplete="new-password"`) that shows only what the caller passes, which should start empty every time; an empty value is not to be sent.
   */
  readonly secret?: boolean;
  /** For a `secret`: the boolean property of the record that says whether it is set. */
  readonly setField?: string;
  /** For a `badge`: the variant of `Badge` for each value (`{ failed: "destructive", active: "success" }`); a value not listed is `secondary`. */
  readonly tones?: Readonly<Record<string, BadgeTone>>;
  /**
   * For a reference to another record: draws the picker that chooses it in a form (an `EntityPicker` of that record), in place of an input. The picker draws its own label, hint and error from what it is given: the `help` and `required` of the spec are not passed on
   * (validation still checks `required`; a picker says a value is optional with its own choice for none). The read view shows the field as its
   * `display` says (`record` with `labelField` for the name).
   */
  readonly picker?: (field: PickerField) => ReactNode;
}

/** What `Fields` gives the `picker` of a `FieldSpec`: the props of an `EntityPicker` that belong to the form. */
export interface PickerField {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly disabled: boolean;
  readonly error: string | undefined;
}

/** The look of a `badge` value: a variant of `Badge` of the `@eolent/ui` contract. */
export type BadgeTone = "default" | "secondary" | "destructive" | "success" | "outline";

/**
 * How the read view (`RecordFields`) shows a value: `text` (the default), `date` (`useDate`, the day only), `datetime` (`useDateTime`, the user's culture and the browser's time zone, with the exact moment in UTC as its title), `number` and `money` (the culture's separators), `boolean` (_Yes_ or _No_),
 * `badge` (a `Badge`, see `tones`), `code` (an id in a fixed-width font with a copy button where the Clipboard API exists), `link` (an `http` or `https` address as a link; anything else stays text) or `record` (a reference shown as a `RecordLink` to the page of that record).
 */
export type DisplayKind =
  "text" | "date" | "datetime" | "number" | "money" | "boolean" | "badge" | "code" | "link" | "record";

/** The parts of a `FieldSpec` that depend on its display kind: a `money` field names its currency, a `record` field the page of the record it refers to. */
export type FieldDisplay =
  | {
      readonly display?: Exclude<DisplayKind, "money" | "record">;
      readonly currency?: never;
      readonly currencyField?: never;
      readonly recordBase?: never;
      /** For a `text` value: the property of this record holding what is shown in its place (the name of a referred record the person has no page for). */
      readonly labelField?: string;
    }
  | {
      readonly display: "money";
      /** The property of the record holding the ISO 4217 code of the amount (the usual case). */
      readonly currencyField: string;
      readonly currency?: never;
      readonly recordBase?: never;
      readonly labelField?: never;
    }
  | {
      readonly display: "money";
      /** A fixed ISO 4217 code, when every amount of the field is in one currency. */
      readonly currency: string;
      readonly currencyField?: never;
      readonly recordBase?: never;
      readonly labelField?: never;
    }
  | {
      readonly display: "record";
      /** The list page of the record the value refers to (`/tickets`): the value is its id and the link goes to `/tickets/<id>`. */
      readonly recordBase: string;
      /** The property of this record holding the name of the referred record, shown as the link's text; without one the id is shown. */
      readonly labelField?: string;
      readonly currency?: never;
      readonly currencyField?: never;
    };

/**
 * One field of a form and of a record's read view: its name is the property of the request body and of the record, and the key of the message `parties.field.<name>` unless a label is given. The value of every form field is text: a `checkbox` holds `"true"` or
 * `"false"` (empty is unset: it shows as unchecked and `booleanOrNull` turns it into `null`, so a form for a create starts a checkbox at `"false"` when the API wants a boolean, as the generated screens do; a change sends only the fields the user touched), a `datetime` the value of a `datetime-local` input (`2026-11-26T10:30`).
 * The read view (`RecordFields`) reads the record's own values and shows them as `display` says; a `money` field without its currency or a `record` field without its page is a compile error.
 */
export type FieldSpec = FieldSpecBase & FieldDisplay;

export type Values = Readonly<Record<string, string>>;

/** The fields of a form, controlled by `values`; the error of a field is shown under it and marks it invalid. */
export function Fields(props: {
  readonly prefix: string;
  readonly specs: readonly FieldSpec[];
  readonly values: Values;
  /** The loaded record, for the `readOnly` fields: they are shown as the read view shows them, from the record's own values. Without it they are shown from `values`. */
  readonly record?: object;
  readonly onChange: (name: string, value: string) => void;
  readonly errors: Readonly<Record<string, string>>;
  readonly disabled?: boolean;
  /** Two columns from the small breakpoint up, for a long form that has room (a record's own page, not a dialog). Default one. */
  readonly columns?: 1 | 2;
  /** False where the focus is moved by the caller (the cells of a `LinesEditor`): a newly refused field then does not take it. */
  readonly focusErrors?: boolean;
}): ReactNode {
  // When a refusal names fields that were not named before, focus goes to the first of them (in the order of the form), which scrolls it into view: the error of a field below the fold, in a long dialog, is not missed. Typing in a field that is still refused does not move focus again.
  const { loose, groups } = groupSpecs(props.specs);
  const invalid = [loose, ...groups.map(([, specs]) => specs)]
    .flat()
    .filter((spec) => errorOf(spec, props.errors) !== undefined)
    .map((spec) => spec.name);
  const invalidKey = invalid.join("|");
  const { prefix } = props;
  // Only a field that is newly refused takes the focus: when a refused field is put right the set of refused fields shrinks, and the focus must stay in the field the person is typing in, not jump to the next refused one.
  const named = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const now = invalidKey === "" ? [] : invalidKey.split("|");
    const first = now.find((field) => !named.current.has(field));
    named.current = new Set(now);
    if (first !== undefined && props.focusErrors !== false) {
      document.getElementById(`${prefix}-${first}`)?.focus();
    }
  }, [invalidKey, prefix, props.focusErrors]);
  const Wrapper = props.columns === 2 ? TwoColumns : Fragment;
  const field = (spec: FieldSpec): ReactNode => {
    const id = `${props.prefix}-${spec.name}`;
    const error = errorOf(spec, props.errors);
    const value = props.values[spec.name] ?? "";
    // A `CodeBlock` draws its own label.
    if (spec.type === "json" && spec.readOnly === true) {
      const record = (props.record ?? {}) as Readonly<Record<string, unknown>>;
      if (!isEmpty(record[spec.name])) {
        return <JsonBlock key={spec.name} id={id} spec={spec} value={record[spec.name]} />;
      }
    }
    if (spec.picker !== undefined && spec.readOnly !== true) {
      return (
        <Fragment key={spec.name}>
          {spec.picker({
            id,
            label: spec.label,
            value,
            onChange: (next) => {
              props.onChange(spec.name, next);
            },
            disabled: props.disabled === true,
            error,
          })}
        </Fragment>
      );
    }
    const common = {
      id,
      value,
      disabled: props.disabled === true,
      required: spec.required === true,
      "aria-invalid": error === undefined ? undefined : true,
      "aria-describedby": error === undefined ? undefined : `${id}-error`,
    } as const;
    return (
      <FormField
        key={spec.name}
        htmlFor={id}
        label={spec.label}
        help={spec.help}
        error={error}
        required={spec.required}
        wide={props.columns === 2 && (spec.wide === true || spec.type === "textarea" || spec.type === "json")}
      >
        {spec.readOnly === true ? (
          // Not a control, so the label's `for` does not reach it: the value is a group named by the label's id (a plain span may not be named).
          <Text as="span" id={id} role="group" aria-labelledby={`${id}-label`}>
            <RecordValue spec={spec} record={props.record ?? props.values} />
          </Text>
        ) : spec.type === "textarea" || spec.type === "json" ? (
          <Textarea
            {...common}
            {...(spec.type === "json" ? { mono: true, rows: 8, spellCheck: false, autoComplete: "off" } : {})}
            onChange={(event) => {
              props.onChange(spec.name, event.target.value);
            }}
          />
        ) : spec.type === "checkbox" ? (
          <Checkbox
            id={id}
            checked={value === "true"}
            disabled={props.disabled === true}
            aria-invalid={error === undefined ? undefined : true}
            aria-describedby={error === undefined ? undefined : `${id}-error`}
            onChange={(event) => {
              props.onChange(spec.name, event.target.checked ? "true" : "false");
            }}
          />
        ) : spec.type === "select" ? (
          <Select
            {...common}
            onChange={(event) => {
              props.onChange(spec.name, event.target.value);
            }}
          >
            {(spec.options ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        ) : (
          <Input
            {...common}
            {...(spec.secret === true ? { autoComplete: "new-password" } : {})}
            type={
              spec.secret === true
                ? "password"
                : spec.type === "email"
                  ? "email"
                  : spec.type === "date"
                    ? "date"
                    : spec.type === "datetime"
                      ? "datetime-local"
                      : "text"
            }
            {...(spec.suggestions === undefined ? {} : { list: `${id}-suggestions`, autoComplete: "off" })}
            {...(spec.type === "decimal" || spec.type === "integer"
              ? {
                  inputMode: spec.type === "decimal" ? ("decimal" as const) : ("numeric" as const),
                  numeric: true,
                }
              : {})}
            onChange={(event) => {
              props.onChange(spec.name, event.target.value);
            }}
          />
        )}
        {spec.suggestions === undefined ? null : (
          <datalist id={`${id}-suggestions`}>
            {spec.suggestions.map((suggestion) => (
              <option key={suggestion.value} value={suggestion.value}>
                {suggestion.label}
              </option>
            ))}
          </datalist>
        )}
      </FormField>
    );
  };
  if (groups.length === 0) {
    return <Wrapper>{loose.map(field)}</Wrapper>;
  }
  // In a section the fields have no container of the form's around them, so one column is a stack of its own.
  const GroupWrapper = props.columns === 2 ? TwoColumns : Stack;
  return (
    <>
      {loose.length === 0 ? null : <Wrapper>{loose.map(field)}</Wrapper>}
      {groups.map(([title, specs]) => (
        <Section key={title} title={title} level={3}>
          <GroupWrapper>{specs.map(field)}</GroupWrapper>
        </Section>
      ))}
    </>
  );
}

/** The message under a field: its own, and for a JSON field also one of a part of its value (`/attributes/colour`), which names the part. */
function errorOf(spec: FieldSpec, errors: Readonly<Record<string, string>>): string | undefined {
  const own = errors[spec.name];
  if (own !== undefined || spec.type !== "json") {
    return own;
  }
  const part = errorWithin(spec.name, errors);
  return part === undefined ? undefined : `${part[0].slice(spec.name.length + 1)}: ${part[1]}`;
}

/** The value of a JSON field as the read view shows it: formatted, its first lines, with _Expand_ and _Copy_. */
function JsonBlock(props: {
  readonly id: string;
  readonly spec: FieldSpec;
  readonly value: unknown;
}): ReactNode {
  const t = useT();
  return (
    <CodeBlock
      id={props.id}
      label={props.spec.label}
      title={props.spec.label}
      value={jsonText(props.value)}
      labels={{
        expand: t("shell.code.expand"),
        copy: t("shell.code.copy"),
        copied: t("shell.code.copied"),
        done: t("shell.code.done"),
      }}
    />
  );
}

/** The fields without a group, and the groups by their titles in the order their first fields come in. */
function groupSpecs(specs: readonly FieldSpec[]): {
  readonly loose: readonly FieldSpec[];
  readonly groups: readonly (readonly [string, readonly FieldSpec[]])[];
} {
  const loose: FieldSpec[] = [];
  const groups = new Map<string, FieldSpec[]>();
  for (const spec of specs) {
    if (spec.group === undefined) {
      loose.push(spec);
    } else {
      groups.set(spec.group, [...(groups.get(spec.group) ?? []), spec]);
    }
  }
  return { loose, groups: [...groups] };
}

function TwoColumns(props: { readonly children?: ReactNode }): ReactNode {
  return <Columns columns={{ sm: 2 }}>{props.children}</Columns>;
}

/**
 * The buttons at the foot of a form in a dialog. They stay at the bottom of the dialog while a long form scrolls above them, so Create is never below the fold (the sticky bar cancels the padding of the
 * dialog to reach its edges).
 */
export function FormActions(props: { readonly children?: ReactNode }): ReactNode {
  return <DialogFooter>{props.children}</DialogFooter>;
}

export { jsonOrNull, jsonText } from "./json-field.ts";

type Translate = Translator["t"];

// The same form as `integerOrNull` converts: a leading + is not one (the value would be sent as text).
const integerPattern = /^-?\d+$/;
const decimalPattern = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;
// The parts after the @ hold no dot themselves, so the match cannot backtrack between them.
const emailPattern = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const guidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What can be said about the values before anything is sent: a required field is empty, a text is longer than the backend takes (counted as the backend counts, in UTF-16 code units), a number is not a number, an e-mail address or an identifier has not the form.
 * It returns the message of the first broken rule of each field that breaks one, keyed by the name of the field, in the language of `t`. The backend stays the authority (a rule it has and this does not is still shown from its answer); these rules only spare a round trip and say it earlier.
 * An empty field is "required" or fine, never a format error; a checkbox has no rule here, and a select and the date fields only "required" (the control keeps their form). `only` limits the check to the named fields: a form that sends just the fields the person changed (a merge patch) validates those, so a stored value that was already outside the rules does not block an unrelated change.
 */
export function validateValues(
  specs: readonly FieldSpec[],
  values: Values,
  t: Translate,
  only?: readonly string[],
): Readonly<Record<string, string>> {
  const found: Record<string, string> = {};
  for (const spec of specs) {
    if (only !== undefined && !only.includes(spec.name)) {
      continue;
    }
    const type = spec.type ?? "text";
    if (type === "checkbox" || spec.readOnly === true) {
      continue;
    }
    const value = (values[spec.name] ?? "").trim();
    if (value === "") {
      if (spec.required === true) {
        found[spec.name] = t("shell.validation.required");
      }
      continue;
    }
    // The controls of a date, a date-time and a select keep the form of their value themselves: only "required" is checked for them.
    if (type === "select" || type === "date" || type === "datetime") {
      continue;
    }
    if (type === "integer" && !integerPattern.test(value)) {
      found[spec.name] = t("shell.validation.integer");
    } else if (type === "decimal" && !decimalPattern.test(value)) {
      found[spec.name] = t("shell.validation.decimal");
    } else if (type === "email" && !emailPattern.test(value)) {
      found[spec.name] = t("shell.validation.email");
    } else if (spec.format === "guid" && !guidPattern.test(value)) {
      found[spec.name] = t("shell.validation.guid");
    } else if (type === "json") {
      const problem = jsonProblem(value, spec.maxLength, t);
      if (problem !== undefined) {
        found[spec.name] = problem;
      }
    } else if (spec.maxLength !== undefined && value.length > spec.maxLength) {
      found[spec.name] = t("shell.validation.maxLength", { max: spec.maxLength });
    }
  }
  return found;
}

/**
 * Client-side validation of a form (`validateValues`) with the state a form needs: `check(values, only?)` validates every field on submit (or just the named ones: the fields of a patch), shows the messages and says whether the form may be sent; `edit(name, values)` re-checks one field the person is typing in
 * while it is marked, so its message goes away when it is right (and no new message appears under a field the person has not been refused for); `clear()` forgets the messages. Pass `errors` to `Fields` (the focus then goes to the first refused field, as for a refusal by the backend, with
 * `aria-invalid` and `aria-describedby`); a refusal by the backend is shown from `useChange` as before and wins over a client message of the same field.
 */
export function useValidation(specs: readonly FieldSpec[]): {
  readonly errors: Readonly<Record<string, string>>;
  readonly check: (values: Values, only?: readonly string[]) => boolean;
  readonly edit: (name: string, values: Values) => void;
  readonly clear: () => void;
} {
  const t = useT();
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const check = useCallback(
    (values: Values, only?: readonly string[]): boolean => {
      const found = validateValues(specs, values, t, only);
      setErrors(found);
      return Object.keys(found).length === 0;
    },
    [specs, t],
  );
  const edit = useCallback(
    (name: string, values: Values): void => {
      setErrors((previous) => {
        if (!Object.hasOwn(previous, name)) {
          return previous;
        }
        const now = validateValues(
          specs.filter((spec) => spec.name === name),
          values,
          t,
        )[name];
        const others = Object.fromEntries(Object.entries(previous).filter(([field]) => field !== name));
        return now === undefined ? others : { ...others, [name]: now };
      });
    },
    [specs, t],
  );
  const clear = useCallback(() => {
    setErrors({});
  }, []);
  return { errors, check, edit, clear };
}

/** The values of a form as the backend knows a resource: a missing or null property is an empty field. */
export function valuesOf(resource: object, names: readonly string[]): Values {
  const source = resource as Readonly<Record<string, unknown>>;
  return Object.fromEntries(
    names.map((name) => {
      const value = source[name];
      return [name, typeof value === "string" ? value : ""];
    }),
  );
}

/**
 * The body of a create: every field as trimmed text, an empty one as `null`. Text only: a number, a checkbox or a date-time field has to be converted before it is sent (`numberOrNull`, `integerOrNull`, `booleanOrNull`; the generated screens do it field by field in `modules/fields.ts`), or the API gets a string where it expects a number or a boolean. The generated type of a create body lists its properties as required (each may be null), and the backend's validators say which must have a
 * value; the caller asserts the generated body type it sends.
 */
export function createBody(values: Values, names: readonly string[]): Record<string, string | null> {
  return Object.fromEntries(
    names.map((name) => [name, (values[name] ?? "").trim() === "" ? null : (values[name] ?? "").trim()]),
  );
}

/** The JSON Merge Patch of a change: only the fields that differ from the loaded resource, an emptied one as `null` (it clears the property). Values are text, like those of `createBody`: convert numbers and booleans before sending. */
export function patchBody(
  values: Values,
  original: Values,
  names: readonly string[],
): Record<string, string | null> {
  const body: Record<string, string | null> = {};
  for (const name of names) {
    const now = (values[name] ?? "").trim();
    if (now !== (original[name] ?? "").trim()) {
      body[name] = now === "" ? null : now;
    }
  }
  return body;
}

/**
 * The notice of a change that was refused because the record changed meanwhile (`412`): what happened and a button that loads the current version. The texts are passed in already localized, because the
 * module that shows it owns its messages; what the user typed stays in the form.
 */
export function StaleNotice(props: {
  readonly stale: boolean;
  readonly onReload: () => void;
  readonly title: string;
  readonly detail: string;
  readonly reloadLabel: string;
}): ReactNode {
  return props.stale ? (
    <Alert variant="destructive">
      <AlertTitle>{props.title}</AlertTitle>
      <AlertDescription
        actionGap="md"
        action={
          <Button variant="outline" size="sm" onClick={props.onReload}>
            {props.reloadLabel}
          </Button>
        }
      >
        {props.detail}
      </AlertDescription>
    </Alert>
  ) : null;
}

const InFilter = createContext(false);

/**
 * Makes the `EntityPicker` inside it a filter of a list's column: the box alone, named for assistive technology by its `label` and not by a visible one, and nothing is asked of the backend before the box is opened.
 */
export function PickerFilter(props: { readonly children: ReactNode }): ReactNode {
  return <InFilter value={true}>{props.children}</InFilter>;
}

/** The field around a picker's box; in a filter of a list the box stands alone, without a visible label but with its hint and message. */
function PickerBox({
  compact,
  id,
  children,
  ...field
}: {
  readonly compact: boolean;
  readonly id: string;
  readonly label: string;
  readonly error?: string | undefined;
  readonly help?: string | undefined;
  readonly children: ReactNode;
}): ReactNode {
  return compact ? (
    <>
      {children}
      {field.help === undefined ? null : (
        <Text id={`${id}-help`} size="sm" tone="muted">
          {field.help}
        </Text>
      )}
      {field.error === undefined ? null : (
        <Text id={`${id}-error`} role="alert" size="sm" tone="destructive">
          {field.error}
        </Text>
      )}
    </>
  ) : (
    <FormField htmlFor={id} {...field}>
      {children}
    </FormField>
  );
}

/** What a picker shows of a record: its identifier and the name that names it. */
export interface PickerOption {
  readonly id: string;
  readonly name: string;
}

/**
 * A picker of a record of which there can be any number (a company, a person), one combobox: the box shows the chosen record's name, typing in it asks the backend for the first matches (`search`), and the matches are a list
 * to choose from with the mouse or the arrow keys, Enter and Escape. The chosen record stays under its name even when the search no longer finds it (`read` gets it by id). It replaces a select of "the first 200", which would hide
 * the rest, and the two controls (a search box and a select) it used to be. The functions must be stable (made from a client); the texts come in already localized.
 */
export function EntityPicker(props: {
  readonly id: string;
  readonly label: string;
  /** The hint inside the empty box ("Find a company"). */
  readonly searchLabel: string;
  /** Said under the box while the matches are only the first ones. */
  readonly moreLabel: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly search: (
    query: string,
    signal: AbortSignal,
  ) => Promise<{ readonly options: readonly PickerOption[]; readonly more: boolean }>;
  readonly read: (id: string, signal: AbortSignal) => Promise<PickerOption>;
  readonly disabled?: boolean;
  /** The text of the choice that means "none" (an empty value), or undefined when a choice is required. */
  readonly emptyLabel?: string | undefined;
  /** The message of a refused value, linked to the box by `aria-invalid` and `aria-describedby`. */
  readonly error?: string | undefined;
}): ReactNode {
  // `text` is what the user is typing; `undefined` while they are not, when the box shows the chosen name.
  const [text, setText] = useState<string | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const query = useDeferredValue((text ?? "").trim());
  const compact = use(InFilter);
  // A filter of a list asks for its matches when it is opened: a list with several of them does not ask for all on load.
  const idle = compact && !open;
  const found = useResource(
    async (signal) => (idle ? { options: [], more: false } : props.search(query, signal)),
    [props.search, query, idle],
  );
  const chosen = useResource(
    async (signal) => (props.value === "" ? undefined : props.read(props.value, signal)),
    [props.read, props.value],
  );
  const options = new Map<string, string>();
  if (chosen.result.state === "done" && chosen.result.value !== undefined) {
    options.set(chosen.result.value.id, chosen.result.value.name);
  }
  if (found.result.state === "done") {
    for (const option of found.result.value.options) {
      options.set(option.id, option.name);
    }
  }
  const choices: readonly PickerOption[] = [
    ...(props.emptyLabel === undefined ? [] : [{ id: "", name: props.emptyLabel }]),
    ...[...options].map(([id, name]) => ({ id, name })),
  ];
  const chosenName = props.value === "" ? "" : (options.get(props.value) ?? "");
  const listId = `${props.id}-list`;
  const pick = (id: string): void => {
    props.onChange(id);
    setText(undefined);
    setOpen(false);
  };
  const more = found.result.state === "done" && found.result.value.more;
  const help = more && open ? props.moreLabel : undefined;
  const describedBy = [
    help === undefined ? "" : `${props.id}-help`,
    props.error === undefined ? "" : `${props.id}-error`,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Popover>
      <Stack gap="sm">
        <PickerBox compact={compact} id={props.id} label={props.label} error={props.error} help={help}>
          <Input
            id={props.id}
            aria-label={compact ? props.label : undefined}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              open && choices[active] !== undefined ? `${props.id}-option-${String(active)}` : undefined
            }
            aria-invalid={props.error === undefined ? undefined : true}
            aria-describedby={describedBy === "" ? undefined : describedBy}
            autoComplete="off"
            placeholder={props.emptyLabel ?? props.searchLabel}
            value={text ?? chosenName}
            disabled={props.disabled === true}
            onFocus={(event) => {
              event.currentTarget.select();
            }}
            onChange={(event) => {
              setText(event.target.value);
              setActive(0);
              setOpen(true);
            }}
            onBlur={() => {
              // What was typed and not chosen is dropped: the box shows the chosen name again.
              setText(undefined);
              setOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                if (!open) {
                  setOpen(true);
                  return;
                }
                const step = event.key === "ArrowDown" ? 1 : -1;
                setActive((current) => Math.max(0, Math.min(choices.length - 1, current + step)));
              } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                // Enter never submits the form the box is in (the form is submitted with its button); with the list open it chooses.
                event.preventDefault();
                const choice = open ? choices[active] : undefined;
                if (choice !== undefined) {
                  pick(choice.id);
                }
              } else if (event.key === "Escape" && open) {
                event.preventDefault();
                event.stopPropagation();
                setText(undefined);
                setOpen(false);
              }
            }}
          />
        </PickerBox>
        {found.result.state === "failed" ? (
          <ProblemAlert problem={found.result.problem} onRetry={found.reload} />
        ) : null}
      </Stack>
      {open ? (
        <Listbox id={listId} aria-label={props.searchLabel} floating>
          {choices.map((choice, index) => (
            <ListboxOption
              key={choice.id === "" ? "(none)" : choice.id}
              id={`${props.id}-option-${String(index)}`}
              active={index === active}
              selected={choice.id === props.value}
              // The mouse goes down before the box loses focus: keeping focus lets the click choose.
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              onMouseEnter={() => {
                setActive(index);
              }}
              onClick={() => {
                pick(choice.id);
              }}
            >
              {choice.name === "" ? "\u00a0" : choice.name}
            </ListboxOption>
          ))}
        </Listbox>
      ) : null}
    </Popover>
  );
}

/** A number typed in a form as the JSON number the API wants; an empty field is null (the backend says whether it is required), text that is not a number stays text so that the backend refuses it with its own message. */
export function numberOrNull(text: string | undefined): number | string | null {
  const value = (text ?? "").trim().replace(",", ".");
  if (value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? value : parsed;
}

/** A whole number typed in a form as the JSON number the API wants; text that is not a number stays text so that the backend refuses it with its own message. */
export function integerOrNull(text: string | undefined): number | string | null {
  const value = (text ?? "").trim();
  if (value === "") {
    return null;
  }
  return /^-?\d+$/.test(value) ? Number(value) : value;
}

/** A checkbox value as the JSON boolean the API wants; an empty (untouched) field is null, and text that is neither `true` nor `false` stays text so that the backend refuses it, like the number helpers. */
export function booleanOrNull(text: string | undefined): boolean | string | null {
  const value = (text ?? "").trim();
  if (value === "") {
    return null;
  }
  return value === "true" ? true : value === "false" ? false : value;
}

/**
 * The read view of a record (decision 4 of the record page plan): a `DetailList` with one `Detail` per field of `specs` but the `formOnly` ones, in their order, in the same columns as `Fields` with `columns={2}` (one below the small breakpoint, two from it up; a `wide`
 * field or a textarea takes the row). Each value is formatted as its `display` says, in the culture of the translator; an empty value (missing, null or empty text) is a dash that a screen reader reads as "not set". A `secret` field shows only whether it is set.
 */
export function RecordFields(props: {
  readonly specs: readonly FieldSpec[];
  /** The record as the backend sent it: its own values, not the text values of a form. */
  readonly record: object;
  /** One column for a narrow place (a side panel); two unless given. */
  readonly columns?: 1 | 2;
}): ReactNode {
  const record = props.record as Readonly<Record<string, unknown>>;
  const idPrefix = useId();
  const detail = (spec: FieldSpec): ReactNode => (
    <Detail key={spec.name} label={spec.label} wide={spec.wide === true || spec.type === "textarea"}>
      <RecordValue spec={spec} record={record} />
      {/* A read-only field has no input to carry its help, so the read view shows it under the value (why a tenant's id matters). */}
      {spec.readOnly === true && spec.help !== undefined ? (
        <Text size="sm" tone="muted">
          {spec.help}
        </Text>
      ) : null}
    </Detail>
  );
  // A JSON value is a block of its own under the list, with its own label; an empty one is a dash in the list like any field.
  const isBlock = (spec: FieldSpec): boolean => spec.type === "json" && !isEmpty(record[spec.name]);
  const list = (specs: readonly FieldSpec[]): ReactNode => {
    const rows = specs.filter((spec) => !isBlock(spec));
    const table = <DetailList columns={props.columns === 1 ? 1 : { sm: 2 }}>{rows.map(detail)}</DetailList>;
    const blocks = specs.filter(isBlock);
    return blocks.length === 0 ? (
      table
    ) : (
      <Stack>
        {rows.length === 0 ? null : table}
        {blocks.map((spec) => (
          <JsonBlock key={spec.name} id={`${idPrefix}-${spec.name}`} spec={spec} value={record[spec.name]} />
        ))}
      </Stack>
    );
  };
  const { loose, groups } = groupSpecs(props.specs.filter((spec) => spec.formOnly !== true));
  if (groups.length === 0) {
    return list(loose);
  }
  return (
    <Stack>
      {loose.length === 0 ? null : list(loose)}
      {groups.map(([title, specs]) => (
        <Section key={title} title={title} level={3}>
          {list(specs)}
        </Section>
      ))}
    </Stack>
  );
}

/** The dash of an empty value, read as "not set" (`shell.record.empty`). */
function EmptyValue(): ReactNode {
  const t = useT();
  return (
    <Text as="span" tone="muted" role="img" aria-label={t("shell.record.empty")}>
      —
    </Text>
  );
}

function isEmpty(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function textOf(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return value.toString();
  }
  // A list of plain values (event types, tags) reads as a list, not as JSON.
  if (Array.isArray(value) && value.every((item) => typeof item === "string" || typeof item === "number")) {
    return value.join(", ");
  }
  // An object (a backend that sends a structure) is shown as JSON; a function or a symbol cannot come from JSON.
  return typeof value === "object" ? JSON.stringify(value) : "";
}

// A decimal the backend sent as text is formatted from the text, so no digit is lost to a double.
const numericText = /^-?\d+(\.\d+)?$/;

function numberValue(value: unknown): number | `${number}` | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === "string" && numericText.test(value.trim())) {
    return value.trim() as `${number}`;
  }
  return undefined;
}

const currencyCode = /^[A-Z]{3}$/;

/** One value of a record, formatted as its field's `display` says, as `RecordFields` shows it (the state badge of a `RecordSection` is one). */
export function RecordValue(props: { readonly spec: FieldSpec; readonly record: object }): ReactNode {
  const t = useT();
  const culture = useCulture();
  const date = useDate();
  const dateTime = useDateTime();
  const { spec } = props;
  const record = props.record as Readonly<Record<string, unknown>>;
  const id = useId();
  if (spec.secret === true) {
    // The value itself is never read: only the flag the record sends beside it.
    const set = spec.setField !== undefined && record[spec.setField] === true;
    return t(set ? "shell.record.set" : "shell.record.notSet");
  }
  const value = record[spec.name];
  if (isEmpty(value)) {
    return <EmptyValue />;
  }
  if (spec.type === "json") {
    return <JsonBlock id={id} spec={spec} value={value} />;
  }
  // A text of several lines reads in its lines, as it was typed.
  if (spec.type === "textarea" && typeof value === "string" && value.includes("\n")) {
    // A line is keyed by where it starts in the text.
    let start = 0;
    return value
      .replaceAll("\r\n", "\n")
      .split("\n")
      .map((line) => {
        const at = start;
        start += line.length + 1;
        return (
          <Fragment key={at}>
            {at === 0 ? null : <br />}
            {line}
          </Fragment>
        );
      });
  }
  const option = spec.options?.find((candidate) => candidate.value === textOf(value))?.label;
  switch (spec.display ?? "text") {
    case "date":
      return date(textOf(value));
    case "datetime": {
      const text = textOf(value);
      const moment = new Date(text);
      return Number.isNaN(moment.getTime()) ? (
        text
      ) : (
        <time dateTime={moment.toISOString()} title={moment.toISOString()}>
          {dateTime(text)}
        </time>
      );
    }
    case "number": {
      const amount = numberValue(value);
      return amount === undefined
        ? textOf(value)
        : formatNumber(culture, amount, undefined, decimalsOf(amount), spec.decimals, spec.grouping);
    }
    case "money": {
      const amount = numberValue(value);
      const code =
        spec.currency ?? (spec.currencyField === undefined ? undefined : record[spec.currencyField]);
      if (amount === undefined) {
        return textOf(value);
      }
      return typeof code === "string" && currencyCode.test(code)
        ? formatNumber(culture, amount, code)
        : formatNumber(culture, amount);
    }
    case "boolean":
      return value === true || value === "true"
        ? t("shell.record.yes")
        : value === false || value === "false"
          ? t("shell.record.no")
          : textOf(value);
    case "badge":
      return <Badge variant={spec.tones?.[textOf(value)] ?? "secondary"}>{option ?? textOf(value)}</Badge>;
    case "code":
      return <CodeValue label={spec.label} text={textOf(value)} />;
    case "link": {
      const text = textOf(value);
      return isWebAddress(text) ? <Link href={text}>{text}</Link> : text;
    }
    case "record": {
      const label = spec.labelField === undefined ? undefined : record[spec.labelField];
      return spec.recordBase === undefined ? (
        textOf(value)
      ) : (
        <RecordLink base={spec.recordBase} id={textOf(value)}>
          {isEmpty(label) ? textOf(value) : textOf(label)}
        </RecordLink>
      );
    }
    default: {
      const label = spec.labelField === undefined ? undefined : record[spec.labelField];
      return isEmpty(label) ? (option ?? textOf(value)) : textOf(label);
    }
  }
}

/** The decimal places a number is written with (`12.3456` has 4), so formatting does not round it; undefined for an exponent form. */
function decimalsOf(amount: number | `${number}`): number | undefined {
  const text = String(amount);
  if (/e/i.test(text)) {
    return undefined;
  }
  const dot = text.indexOf(".");
  // Intl takes at most 100 fraction digits.
  return dot === -1 ? 0 : Math.min(text.length - dot - 1, 100);
}

function formatNumber(
  culture: string,
  amount: number | `${number}`,
  currency?: string,
  decimals?: number,
  atLeast = 0,
  grouping = true,
): string {
  try {
    return new Intl.NumberFormat(
      culture,
      currency !== undefined
        ? { style: "currency", currency }
        : {
            minimumFractionDigits: atLeast,
            ...(decimals === undefined ? {} : { maximumFractionDigits: Math.max(atLeast, decimals) }),
            ...(grouping ? {} : { useGrouping: false }),
          },
    ).format(amount);
  } catch {
    return currency === undefined ? String(amount) : `${String(amount)} ${currency}`;
  }
}

function isWebAddress(text: string): boolean {
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** An id in a fixed-width font, with a copy button where the Clipboard API exists (not in an insecure context); without it the value stays selectable text. */
function CodeValue(props: { readonly label: string; readonly text: string }): ReactNode {
  const t = useT();
  const { canCopy, copied, copy } = useCopy(props.text);
  return (
    <Inline gap="sm" wrap>
      <Code>{props.text}</Code>
      {canCopy ? (
        <Button
          variant="ghost"
          size="xs"
          aria-label={t(copied ? "shell.record.copiedLabel" : "shell.record.copyLabel", {
            label: props.label,
          })}
          onClick={copy}
        >
          {t(copied ? "shell.record.copied" : "shell.record.copy")}
        </Button>
      ) : null}
    </Inline>
  );
}
