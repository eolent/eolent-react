import { useCallback } from "react";
import type { ReactNode } from "react";
import { useT } from "@eolent/shell";
import { useNamesById } from "@eolent/shell/data";
import { EntityPicker } from "@eolent/shell/forms";
import { useClient } from "./client.tsx";

interface PickerProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly disabled?: boolean;
  /** The text of the "none" option, for a filter; a form that needs a choice leaves it out. */
  readonly emptyLabel?: string;
  readonly error?: string | undefined;
}

/** A picker of a company for any number of companies (the backend searches by name, number and e-mail, and says when more match). */
export function CompanyPicker(props: PickerProps): ReactNode {
  const t = useT();
  const client = useClient();
  const search = useCallback(
    async (query: string, signal: AbortSignal) => {
      const page = await client.get("/api/v1/companies", {
        query: { limit: 25, ...(query === "" ? {} : { q: query }) },
        filter: { status: "active,deactivated" },
        signal,
      });
      return {
        options: page.items.map((company) => ({ id: company.id, name: company.name })),
        more: page.nextCursor !== null,
      };
    },
    [client],
  );
  const read = useCallback(
    async (id: string, signal: AbortSignal) => {
      const company = await client.get("/api/v1/companies/{companyId}", { path: { companyId: id }, signal });
      return { id: company.id, name: company.name };
    },
    [client],
  );
  return (
    <EntityPicker
      id={props.id}
      label={props.label}
      searchLabel={t("parties.picker.company")}
      moreLabel={t("parties.picker.more")}
      value={props.value}
      onChange={props.onChange}
      search={search}
      read={read}
      disabled={props.disabled === true}
      emptyLabel={props.emptyLabel}
      error={props.error}
    />
  );
}

/** A picker of a person for any number of people. */
export function PersonPicker(props: PickerProps): ReactNode {
  const t = useT();
  const client = useClient();
  const search = useCallback(
    async (query: string, signal: AbortSignal) => {
      const page = await client.get("/api/v1/people", {
        query: { limit: 25, ...(query === "" ? {} : { q: query }) },
        filter: { status: "active,deactivated" },
        signal,
      });
      return {
        options: page.items.map((person) => ({
          id: person.id,
          name: `${person.lastName} ${person.firstName}`,
        })),
        more: page.nextCursor !== null,
      };
    },
    [client],
  );
  const read = useCallback(
    async (id: string, signal: AbortSignal) => {
      const person = await client.get("/api/v1/people/{personId}", { path: { personId: id }, signal });
      return { id: person.id, name: `${person.lastName} ${person.firstName}` };
    },
    [client],
  );
  return (
    <EntityPicker
      id={props.id}
      label={props.label}
      searchLabel={t("parties.picker.person")}
      moreLabel={t("parties.picker.more")}
      value={props.value}
      onChange={props.onChange}
      search={search}
      read={read}
      disabled={props.disabled === true}
      emptyLabel={props.emptyLabel}
      error={props.error}
    />
  );
}

/** The names of the companies and people that the rows of a list point at, read by id. */
export function useRecordNames(
  companyIds: readonly string[],
  personIds: readonly string[],
): { readonly company: (id: string) => string; readonly person: (id: string) => string } {
  const client = useClient();
  const readCompany = useCallback(
    async (id: string, signal: AbortSignal) =>
      (await client.get("/api/v1/companies/{companyId}", { path: { companyId: id }, signal })).name,
    [client],
  );
  const readPerson = useCallback(
    async (id: string, signal: AbortSignal) => {
      const person = await client.get("/api/v1/people/{personId}", { path: { personId: id }, signal });
      return `${person.lastName} ${person.firstName}`;
    },
    [client],
  );
  return { company: useNamesById(companyIds, readCompany), person: useNamesById(personIds, readPerson) };
}
