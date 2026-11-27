import type { ReactNode } from "react";
import { Fragment, useCallback, useDeferredValue, useEffect, useRef, useState } from "react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  FormField,
  Input,
  Select,
  Textarea,
  cn,
} from "@eolent/ui";
import { useResource } from "./data.tsx";
import { useT } from "./i18n.tsx";
import type { Translator } from "./translator.ts";
import { ProblemAlert } from "./problem.tsx";

/**
 * One field of a form: its name is the property of the request body and the key of the message `parties.field.<name>` unless a label is given. The value of every field is text: a `checkbox` holds `"true"` or
 * `"false"` (empty is unset: it shows as unchecked and `booleanOrNull` turns it into `null`, so a form for a create starts a checkbox at `"false"` when the API wants a boolean, as the generated screens do; a change sends only the fields the user touched), a `datetime` the value of a `datetime-local` input (`2026-11-26T10:30`).
 */
export interface FieldSpec {
  readonly name: string;
  readonly label: string;
  /** `decimal` and `integer` are text boxes for numbers: a numeric keyboard on a phone, right-aligned digits; what is typed is still sent as text for the backend to judge. */
  readonly type?:
    "text" | "email" | "textarea" | "select" | "date" | "datetime" | "decimal" | "integer" | "checkbox";
  readonly options?: readonly { readonly value: string; readonly label: string }[];
  /** For a text field: values to suggest while typing (a country, a currency), shown by the browser as a list that narrows with the typing. The field stays free text, so any other value is still sent and the backend judges it. */
  readonly suggestions?: readonly { readonly value: string; readonly label: string }[];
  readonly help?: string | undefined;
  readonly required?: boolean;
  /** For a text field: the longest value, counted in UTF-16 code units like the backend's `MaximumLength` (an emoji counts two), so a value the client accepts is not refused by the server for its length. */
  readonly maxLength?: number;
  /** A format the value must have: `guid` is the textual form of a UUID. The types `email`, `integer` and `decimal` have their own formats. */
  readonly format?: "guid";
  /** In a form of two columns the field takes the whole row (a textarea always does). */
  readonly wide?: boolean;
}

export type Values = Readonly<Record<string, string>>;

/** The fields of a form, controlled by `values`; the error of a field is shown under it and marks it invalid. */
export function Fields(props: {
  readonly prefix: string;
  readonly specs: readonly FieldSpec[];
  readonly values: Values;
  readonly onChange: (name: string, value: string) => void;
  readonly errors: Readonly<Record<string, string>>;
  readonly disabled?: boolean;
  /** Two columns from the small breakpoint up, for a long form that has room (a record's own page, not a dialog). Default one. */
  readonly columns?: 1 | 2;
}): ReactNode {
  // When a refusal names fields that were not named before, focus goes to the first of them (in the order of the form), which scrolls it into view: the error of a field below the fold, in a long dialog, is not missed. Typing in a field that is still refused does not move focus again.
  const invalid = props.specs
    .filter((spec) => props.errors[spec.name] !== undefined)
    .map((spec) => spec.name);
  const invalidKey = invalid.join("|");
  const { prefix } = props;
  // Only a field that is newly refused takes the focus: when a refused field is put right the set of refused fields shrinks, and the focus must stay in the field the person is typing in, not jump to the next refused one.
  const named = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const now = invalidKey === "" ? [] : invalidKey.split("|");
    const first = now.find((field) => !named.current.has(field));
    named.current = new Set(now);
    if (first !== undefined) {
      document.getElementById(`${prefix}-${first}`)?.focus();
    }
  }, [invalidKey, prefix]);
  const Wrapper = props.columns === 2 ? TwoColumns : Fragment;
  return (
    <Wrapper>
      {props.specs.map((spec) => {
        const id = `${props.prefix}-${spec.name}`;
        const error = props.errors[spec.name];
        const value = props.values[spec.name] ?? "";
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
            className={
              props.columns === 2 && (spec.wide === true || spec.type === "textarea")
                ? "sm:col-span-2"
                : undefined
            }
          >
            {spec.type === "textarea" ? (
              <Textarea
                {...common}
                onChange={(event) => {
                  props.onChange(spec.name, event.target.value);
                }}
              />
            ) : spec.type === "checkbox" ? (
              <input
                id={id}
                type="checkbox"
                className="size-4 accent-primary"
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
                type={
                  spec.type === "email"
                    ? "email"
                    : spec.type === "date"
                      ? "date"
                      : spec.type === "datetime"
                        ? "datetime-local"
                        : "text"
                }
                {...(spec.suggestions === undefined
                  ? {}
                  : { list: `${id}-suggestions`, autoComplete: "off" })}
                {...(spec.type === "decimal" || spec.type === "integer"
                  ? {
                      inputMode: spec.type === "decimal" ? ("decimal" as const) : ("numeric" as const),
                      className: "text-right tabular-nums",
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
      })}
    </Wrapper>
  );
}

function TwoColumns(props: { readonly children?: ReactNode }): ReactNode {
  return <div className="grid gap-4 sm:grid-cols-2">{props.children}</div>;
}

/**
 * The buttons at the foot of a form in a dialog. They stay at the bottom of the dialog while a long form scrolls above them, so Create is never below the fold (the sticky bar cancels the padding of the
 * dialog to reach its edges).
 */
export function FormActions(props: { readonly children?: ReactNode }): ReactNode {
  return (
    <div className="sticky bottom-0 -mx-6 -mb-6 flex justify-end gap-2 border-t border-border bg-card px-6 py-3">
      {props.children}
    </div>
  );
}

type Translate = Translator["t"];

// The same form as `integerOrNull` converts: a leading + is not one (the value would be sent as text).
const integerPattern = /^-?\d+$/;
const decimalPattern = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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
    if (type === "checkbox") {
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
      <AlertDescription>
        {props.detail}
        <Button variant="outline" size="sm" className="ml-3" onClick={props.onReload}>
          {props.reloadLabel}
        </Button>
      </AlertDescription>
    </Alert>
  ) : null;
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
  const found = useResource((signal) => props.search(query, signal), [props.search, query]);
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
  return (
    <div className="relative flex flex-col gap-2">
      <FormField
        htmlFor={props.id}
        label={props.label}
        error={props.error}
        help={more && open ? props.moreLabel : undefined}
      >
        <Input
          id={props.id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && choices[active] !== undefined ? `${props.id}-option-${String(active)}` : undefined
          }
          aria-invalid={props.error === undefined ? undefined : true}
          aria-describedby={props.error === undefined ? undefined : `${props.id}-error`}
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
      </FormField>
      {found.result.state === "failed" ? (
        <ProblemAlert problem={found.result.problem} onRetry={found.reload} />
      ) : null}
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={props.searchLabel}
          className="absolute left-0 top-full z-10 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-card p-1 shadow-md"
        >
          {choices.map((choice, index) => (
            <li
              key={choice.id === "" ? "(none)" : choice.id}
              id={`${props.id}-option-${String(index)}`}
              role="option"
              aria-selected={choice.id === props.value}
              className={cn(
                "cursor-pointer rounded px-2 py-1.5 text-sm",
                index === active && "bg-muted",
                choice.id === props.value && "font-medium",
              )}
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
            </li>
          ))}
        </ul>
      ) : null}
    </div>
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
