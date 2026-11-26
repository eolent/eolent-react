import { useCallback } from "react";
import type { RecordSearch, SearchDefinition } from "@eolent/core";
import { useClient } from "./client.tsx";

/** How many records of one kind the palette shows: it is a way to jump, the list pages are for browsing. */
const shown = 5;

/** Searches the companies (by name, registration number, tax number and e-mail: the backend decides) for the "Go to" palette. */
function useCompanySearch(): RecordSearch {
  const client = useClient();
  return useCallback(
    async (query, signal) => {
      const page = await client.get("/api/v1/companies", { query: { limit: shown, q: query }, signal });
      return page.items.map((company) => ({
        id: company.id,
        label: company.name,
        path: `/companies/${company.id}`,
      }));
    },
    [client],
  );
}

/** Searches the people (by name and e-mail) for the "Go to" palette. */
function usePersonSearch(): RecordSearch {
  const client = useClient();
  return useCallback(
    async (query, signal) => {
      const page = await client.get("/api/v1/people", { query: { limit: shown, q: query }, signal });
      return page.items.map((person) => ({
        id: person.id,
        label: `${person.firstName} ${person.lastName}`.trim(),
        detail: person.email ?? undefined,
        path: `/people/${person.id}`,
      }));
    },
    [client],
  );
}

/** The record searches of the Parties module. */
export const partiesSearches: readonly SearchDefinition[] = [
  {
    id: "parties.search.companies",
    label: "parties.search.companies",
    permission: "Parties.Companies.Read",
    useSearch: useCompanySearch,
  },
  {
    id: "parties.search.people",
    label: "parties.search.people",
    permission: "Parties.People.Read",
    useSearch: usePersonSearch,
  },
];
