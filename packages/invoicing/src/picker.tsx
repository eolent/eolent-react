import { useDeferredValue, useState } from "react";
import type { ReactNode } from "react";
import { ProblemAlert, useT } from "@eolent/shell";
import { useResource } from "@eolent/shell/data";
import { FormField, Input, Select } from "@eolent/ui";
import { useClient } from "./client.tsx";

/**
 * A picker of a company (a Parties record) for any number of companies: the user types part of a name, the backend searches (`q`, the first 25 matches), and the chosen company stays in the list under its
 * name even when the search no longer finds it. It replaces a select of "the first 200", which would hide the rest.
 */
export function CompanyPicker(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly disabled?: boolean;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const found = useResource(
    (signal) => client.get("/api/v1/companies", { query: { limit: 25, ...(q === "" ? {} : { q }) }, signal }),
    [client, q],
  );
  const chosen = useResource(
    async (signal) =>
      props.value === ""
        ? undefined
        : client.get("/api/v1/companies/{companyId}", { path: { companyId: props.value }, signal }),
    [client, props.value],
  );
  const options = new Map<string, string>();
  if (chosen.result.state === "done" && chosen.result.value !== undefined) {
    options.set(chosen.result.value.id, chosen.result.value.name);
  }
  if (found.result.state === "done") {
    for (const company of found.result.value.items) {
      options.set(company.id, company.name);
    }
  }
  const more = found.result.state === "done" && found.result.value.nextCursor !== null;
  return (
    <div className="flex flex-col gap-2">
      <FormField
        htmlFor={`${props.id}-search`}
        label={t("invoicing.picker.search")}
        help={more ? t("invoicing.picker.more") : undefined}
      >
        <Input
          id={`${props.id}-search`}
          value={search}
          disabled={props.disabled === true}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
      </FormField>
      {found.result.state === "failed" ? (
        <ProblemAlert problem={found.result.problem} onRetry={found.reload} />
      ) : null}
      <FormField htmlFor={props.id} label={props.label}>
        <Select
          id={props.id}
          value={props.value}
          disabled={props.disabled === true}
          onChange={(event) => {
            props.onChange(event.target.value);
          }}
        >
          <option value="" />
          {[...options].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
      </FormField>
    </div>
  );
}

/** The names of the companies with these ids, read one by one (a few ids, for example the sellers of a tenant): an id that cannot be read shows as itself. */
export function useCompanyNames(ids: readonly string[]): (id: string) => string {
  const client = useClient();
  const key = [...new Set(ids)].sort().join(",");
  const { result } = useResource(
    async (signal) => {
      const entries = await Promise.all(
        key === ""
          ? []
          : key.split(",").map(async (id) => {
              try {
                const company = await client.get("/api/v1/companies/{companyId}", {
                  path: { companyId: id },
                  signal,
                });
                return [id, company.name] as const;
              } catch {
                return [id, id] as const;
              }
            }),
      );
      return new Map(entries);
    },
    [client, key],
  );
  return (id) => (result.state === "done" ? (result.value.get(id) ?? id) : id);
}
