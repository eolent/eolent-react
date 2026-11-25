import { useCallback } from "react";
import type { ReactNode } from "react";
import { useT } from "@eolent/shell";
import { useNamesById } from "@eolent/shell/data";
import { EntityPicker } from "@eolent/shell/forms";
import { useClient } from "./client.tsx";

/** A picker of a company (a Parties record) for any number of companies: the user types part of a name and the backend searches. See `EntityPicker`. */
export function CompanyPicker(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly disabled?: boolean;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const search = useCallback(
    async (query: string, signal: AbortSignal) => {
      const page = await client.get("/api/v1/companies", {
        query: { limit: 25, ...(query === "" ? {} : { q: query }) },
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
      searchLabel={t("invoicing.picker.search")}
      moreLabel={t("invoicing.picker.more")}
      value={props.value}
      onChange={props.onChange}
      search={search}
      read={read}
      disabled={props.disabled === true}
    />
  );
}

/** The names of the companies with these ids, read one by one (a few ids, for example the sellers of a tenant): an id that cannot be read shows as itself. */
export function useCompanyNames(ids: readonly string[]): (id: string) => string {
  const client = useClient();
  const read = useCallback(
    async (id: string, signal: AbortSignal) =>
      (await client.get("/api/v1/companies/{companyId}", { path: { companyId: id }, signal })).name,
    [client],
  );
  return useNamesById(ids, read);
}
