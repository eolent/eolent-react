import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import { usePermission } from "@eolent/core/react";
import { useT } from "@eolent/shell";
import { EntityPicker } from "@eolent/shell/forms";
import type { PickerOption } from "@eolent/shell/forms";
import { useClient } from "./client.tsx";

/** How many people one search asks for: a picker shows the first matches and the person types more of the name to narrow them. */
const pageSize = 20;
/** How long the box waits after the last keystroke before it asks the backend. */
const debounceMs = 250;
/** How much of an id is shown where a person has no name. */
const idStart = 8;

/** Resolves after `ms`, or rejects when the call is cancelled first (the search of an older keystroke). */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : new Error("aborted"));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal.reason instanceof Error ? signal.reason : new Error("aborted"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * A picker of one person of the tenant, for an owner or an assignee field: one combobox over the names-only lookup `GET /api/v1/user-lookup` (`identityPeopleList`, permission `Identity.People.Read`, which every active user holds
 * through the Everyone role). Typing searches the display name (after a short pause, 20 matches at most, the first ones only: a hint says so and typing more narrows them); the value is the id of the chosen person and the box shows
 * their name. A person with no name is shown as "(no name)" and the start of their id. The lookup has no read by id, so the name of a chosen person is the one the search returned; a value the picker has not seen
 * (a record opened with an owner already set) shows the start of its id until the search finds that person, which it does when the person is among the first 20 or is typed. The server alone decides what a caller may pick:
 * the picker is a convenience, never protection. A caller who does not hold `Identity.People.Read` gets `fallback` instead (a read-only name, a typed id, or nothing, the default).
 */
export function PersonPicker(props: {
  readonly id: string;
  readonly label: string;
  /** The id of the chosen person, or "" for none. */
  readonly value: string;
  readonly onChange: (id: string) => void;
  /** What a caller who may not look people up sees in place of the picker: a node, or a function of the current value (a read-only name the module already has, a typed-id input). Nothing by default. */
  readonly fallback?: ReactNode | ((value: string) => ReactNode);
  /** The text of the choice that means "none" (an empty value), or undefined when a choice is required. */
  readonly emptyLabel?: string | undefined;
  readonly disabled?: boolean;
  /** The message of a refused value, linked to the box by `aria-invalid` and `aria-describedby`. */
  readonly error?: string | undefined;
}): ReactNode {
  const mayLookUp = usePermission("Identity.People.Read");
  if (!mayLookUp) {
    return typeof props.fallback === "function" ? props.fallback(props.value) : (props.fallback ?? null);
  }
  return <LookupPicker {...props} />;
}

function LookupPicker(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly emptyLabel?: string | undefined;
  readonly disabled?: boolean;
  readonly error?: string | undefined;
}): ReactNode {
  const t = useT();
  const client = useClient();
  // The names the search has returned, by id: the lookup cannot be asked for one person. It is state, so that `read` changes when a name arrives and the picker reads the chosen person again.
  const [seen, setSeen] = useState<ReadonlyMap<string, string>>(() => new Map());
  const nameOf = useCallback(
    (id: string, displayName: string | null): string =>
      displayName ?? t("identity.people.noName", { id: id.slice(0, idStart) }),
    [t],
  );
  const search = useCallback(
    async (
      query: string,
      signal: AbortSignal,
    ): Promise<{ readonly options: readonly PickerOption[]; readonly more: boolean }> => {
      if (query !== "") {
        await pause(debounceMs, signal);
      }
      const page = await client.get("/api/v1/user-lookup", {
        query: { limit: pageSize, ...(query === "" ? {} : { q: query }) },
        signal,
      });
      const options = page.items.map((person) => ({
        id: person.id,
        name: nameOf(person.id, person.displayName),
      }));
      setSeen((previous) =>
        options.every((option) => previous.get(option.id) === option.name)
          ? previous
          : new Map([...previous, ...options.map((option) => [option.id, option.name] as const)]),
      );
      return { options, more: page.nextCursor !== null };
    },
    [client, nameOf],
  );
  const read = useCallback(
    (id: string): Promise<PickerOption> =>
      Promise.resolve({
        id,
        name: seen.get(id) ?? t("identity.people.unknown", { id: id.slice(0, idStart) }),
      }),
    [t, seen],
  );
  return (
    <EntityPicker
      id={props.id}
      label={props.label}
      searchLabel={t("identity.people.search")}
      moreLabel={t("identity.people.more")}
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
