import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle, Button, FormField, Input, Select, Textarea } from "@eolent/ui";

/** One field of a form: its name is the property of the request body and the key of the message `parties.field.<name>` unless a label is given. */
export interface FieldSpec {
  readonly name: string;
  readonly label: string;
  readonly type?: "text" | "email" | "textarea" | "select" | "date";
  readonly options?: readonly { readonly value: string; readonly label: string }[];
  readonly help?: string | undefined;
  readonly required?: boolean;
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
}): ReactNode {
  return (
    <>
      {props.specs.map((spec) => {
        const id = `${props.prefix}-${spec.name}`;
        const error = props.errors[spec.name];
        const value = props.values[spec.name] ?? "";
        const common = {
          id,
          value,
          disabled: props.disabled === true,
          "aria-invalid": error === undefined ? undefined : true,
          "aria-describedby": error === undefined ? undefined : `${id}-error`,
        } as const;
        return (
          <FormField key={spec.name} htmlFor={id} label={spec.label} help={spec.help} error={error}>
            {spec.type === "textarea" ? (
              <Textarea
                {...common}
                onChange={(event) => {
                  props.onChange(spec.name, event.target.value);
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
                type={spec.type === "email" ? "email" : spec.type === "date" ? "date" : "text"}
                required={spec.required === true}
                onChange={(event) => {
                  props.onChange(spec.name, event.target.value);
                }}
              />
            )}
          </FormField>
        );
      })}
    </>
  );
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
 * The body of a create: every field, an empty one as `null`. The generated type of a create body lists its properties as required (each may be null), and the backend's validators say which must have a
 * value; the caller asserts the generated body type it sends.
 */
export function createBody(values: Values, names: readonly string[]): Record<string, string | null> {
  return Object.fromEntries(
    names.map((name) => [name, (values[name] ?? "").trim() === "" ? null : (values[name] ?? "").trim()]),
  );
}

/** The JSON Merge Patch of a change: only the fields that differ from the loaded resource, an emptied one as `null` (it clears the property). */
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
