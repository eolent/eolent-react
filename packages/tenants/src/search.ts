import { useCallback } from "react";
import type { RecordSearch, SearchDefinition } from "@eolent/core";
import { useClient } from "./client.tsx";

/** How many records of one kind the palette shows: it is a way to jump, the list pages are for browsing. */
const shown = 5;

/** Searches the tenants (by name and slug: the backend decides) for the "Go to" palette. */
function useTenantSearch(): RecordSearch {
  const client = useClient();
  return useCallback(
    async (query, signal) => {
      const page = await client.get("/api/v1/tenants", { query: { limit: shown, q: query }, signal });
      return page.items.map((tenant) => ({
        id: tenant.id,
        label: tenant.name,
        detail: tenant.slug,
        path: `/tenants/${tenant.id}`,
      }));
    },
    [client],
  );
}

/** The record searches of the Tenants module. */
export const tenantsSearches: readonly SearchDefinition[] = [
  {
    id: "tenants.search.tenants",
    label: "tenants.search.tenants",
    permission: "Tenants.Tenants.Read",
    multiTenantOnly: true,
    useSearch: useTenantSearch,
  },
];
