import { useCallback } from "react";
import type { RecordSearch, SearchDefinition } from "@eolent/core";
import { useClient } from "./client.tsx";

/** How many records of one kind the palette shows: it is a way to jump, the list pages are for browsing. */
const shown = 5;

/** Searches the users (by name and e-mail: the backend decides) for the "Go to" palette. */
function useUserSearch(): RecordSearch {
  const client = useClient();
  return useCallback(
    async (query, signal) => {
      const page = await client.get("/api/v1/users", { query: { limit: shown, q: query }, signal });
      return page.items.map((user) => ({
        id: user.id,
        label: user.displayName ?? user.email,
        detail: user.displayName === null ? undefined : user.email,
        path: `/users/${user.id}`,
      }));
    },
    [client],
  );
}

/** The record searches of the Identity module. */
export const identitySearches: readonly SearchDefinition[] = [
  {
    id: "identity.search.users",
    label: "identity.search.users",
    permission: "Identity.Users.Read",
    useSearch: useUserSearch,
  },
];
