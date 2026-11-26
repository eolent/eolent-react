import { useCallback } from "react";
import type { RecordSearch, SearchDefinition } from "@eolent/core";
import { useClient } from "./client.tsx";

/** How many invoices the palette shows: it is a way to jump, the list page is for browsing. */
const shown = 5;

/** Searches the invoices by document number (what the backend's `q` finds; a draft has no number yet) for the "Go to" palette. */
function useInvoiceSearch(): RecordSearch {
  const client = useClient();
  return useCallback(
    async (query, signal) => {
      const page = await client.get("/api/v1/invoices", { query: { limit: shown, q: query }, signal });
      return page.items.map((invoice) => ({
        id: invoice.id,
        label: invoice.documentNumber ?? invoice.id,
        detail: invoice.issueDate,
        path: `/invoices/${invoice.id}`,
      }));
    },
    [client],
  );
}

/** The record searches of the Invoicing module. */
export const invoicingSearches: readonly SearchDefinition[] = [
  {
    id: "invoicing.search.invoices",
    label: "invoicing.search.invoices",
    permission: "Invoicing.Invoices.Read",
    useSearch: useInvoiceSearch,
  },
];
