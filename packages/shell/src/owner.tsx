import { useEffect } from "react";
import type { ReactNode } from "react";
import { Button, FormField, Select, Stack } from "@eolent/ui";
import { useT } from "./i18n.tsx";
import { useSearchState } from "./router.tsx";

// The screens of an entity whose records belong to a person or a department (hub ADR 0034, spec/record-access.md): the "Mine / All" choice of the list and the picker of a record's department. What they show and offer is a convenience:
// the server alone decides what a caller sees and may name, so nothing here is protection.

/** Which records a list of an owned entity shows to a person who may read all of them: `all` (what the server sends) or `mine` (the records that are theirs by the entity's rule). */
export type OwnerScope = "all" | "mine";

/** The scope of a list, kept in the address (`?mine=1`; `all` is left out), so that a list can be linked, reloaded and left with Back. */
export function useOwnerScope(): readonly [OwnerScope, (scope: OwnerScope) => void] {
  const [{ mine }, update] = useSearchState({ mine: "" });
  return [
    mine === "1" ? "mine" : "all",
    (scope) => {
      update({ mine: scope === "mine" ? "1" : "" });
    },
  ];
}

/**
 * The _Mine_ and _All_ choice in the toolbar of a list page (`toolbar` of `useListPage`). Show it only to a person who holds the entity's ReadAll permission: a person without it sees only their own records, and a choice that cannot change anything
 * is noise. The texts are the shell's (`shell.owner.*`) unless given.
 */
export function OwnerScopeFilter(props: {
  readonly value: OwnerScope;
  readonly onChange: (scope: OwnerScope) => void;
  /** The name of the choice for assistive technology (default: the shell's _Records_). */
  readonly label?: string;
}): ReactNode {
  const t = useT();
  const choice = (scope: OwnerScope, text: string): ReactNode => (
    <Button
      variant={props.value === scope ? "default" : "outline"}
      size="sm"
      aria-pressed={props.value === scope}
      onClick={() => {
        props.onChange(scope);
      }}
    >
      {text}
    </Button>
  );
  return (
    <div role="group" aria-label={props.label ?? t("shell.owner.scope")}>
      <Stack direction="horizontal" gap="sm" align="center">
        {choice("all", t("shell.owner.all"))}
        {choice("mine", t("shell.owner.mine"))}
      </Stack>
    </div>
  );
}

/** A department (or another owner) a record can be given to. */
export interface OwnerOption {
  readonly id: string;
  readonly name: string;
}

/**
 * The select of a record's department in a create or change form: the options are what the caller may name (their own departments, or every active one for a person who holds WriteAll), read by the screen; `null` while they are read. When
 * `pickOnly` is true and there is exactly one option and no value yet, it is chosen, because the server would choose it too and nothing is left to decide. Use it as the `picker` of a `FieldSpec`.
 */
export function OwnerSelect(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly options: readonly OwnerOption[] | null;
  /** The text of the choice that means "none" (an empty value), or undefined when a choice is required. */
  readonly emptyLabel?: string | undefined;
  readonly pickOnly?: boolean;
  readonly disabled?: boolean;
  readonly error?: string | undefined;
}): ReactNode {
  const { options, value, onChange, pickOnly } = props;
  const only = pickOnly === true && options !== null && options.length === 1 ? options[0] : undefined;
  useEffect(() => {
    if (only !== undefined && value === "") {
      onChange(only.id);
    }
  }, [only, value, onChange]);
  // A value the options do not list (a department the caller left) stays visible, under its id, so that the select never shows one department and sends another.
  const unlisted = value !== "" && options !== null && !options.some((option) => option.id === value);
  const empty = props.emptyLabel !== undefined || value === "" || options === null;
  return (
    <FormField
      htmlFor={props.id}
      label={props.label}
      error={props.error}
      required={props.emptyLabel === undefined}
    >
      <Select
        id={props.id}
        value={value}
        disabled={props.disabled === true || options === null}
        required={props.emptyLabel === undefined}
        aria-invalid={props.error === undefined ? undefined : true}
        aria-describedby={props.error === undefined ? undefined : `${props.id}-error`}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {empty ? <option value="">{props.emptyLabel ?? ""}</option> : null}
        {unlisted ? <option value={value}>{value}</option> : null}
        {(options ?? []).map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </Select>
    </FormField>
  );
}
