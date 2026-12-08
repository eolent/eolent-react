import { createContext, use, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "@eolent/ui";
import type { LinkProps } from "@eolent/ui";

/** How a move is made: `replace` changes the current entry of the history (filters being typed) instead of adding one. */
export interface NavigateOptions {
  readonly replace?: boolean | undefined;
}

interface RouteState {
  /** The path of the page being shown. */
  readonly path: string;
  /** The query string of the address (`?q=acme`, or empty), or `undefined` when the host does not give it: a page then keeps its filters as plain state. */
  readonly search?: string | undefined;
  /** The values of the parameters of the route that serves it. */
  readonly params: Readonly<Record<string, string>>;
  /** Moves to another path of the application; the path may have a query string. */
  readonly navigate: (path: string, options?: NavigateOptions) => void;
  /** True while a "+ Create" choice waits for this page to open its dialog; used by a host that gives no query string (the choice cannot travel in the address). */
  readonly createRequested?: boolean | undefined;
  /** Says the request was taken. */
  readonly clearCreate?: (() => void) | undefined;
  /** The query string as the last change of any `useSearchState` of the page left it, until the host renders the new one: two changes in one event (a search box and a grid's filters, "Clear filters") each start from the other's result, not from the address they both read. */
  readonly pending?: { current: string | undefined };
}

const RouteContext = createContext<RouteState | undefined>(undefined);

/** Gives the pages the path, the parameters of their route and `navigate`. The shell renders it around the page; a test of a page may render it too. */
export function RouteProvider(props: {
  readonly path: string;
  readonly search?: string | undefined;
  readonly params: Readonly<Record<string, string>>;
  readonly navigate: (path: string, options?: NavigateOptions) => void;
  readonly createRequested?: boolean | undefined;
  readonly clearCreate?: (() => void) | undefined;
  readonly children?: ReactNode;
}): ReactNode {
  const pending = useRef<string | undefined>(props.search);
  pending.current = props.search;
  return <RouteContext value={{ ...props, pending }}>{props.children}</RouteContext>;
}

/** The values of the parameters of the current route (`{ id }` for `/invoices/:id`); empty outside a shell. */
export function useRouteParams(): Readonly<Record<string, string>> {
  return use(RouteContext)?.params ?? {};
}

/** The address of a record of a list page: `/invoices` and `42` give `/invoices/42` (the id is escaped). */
export function recordPath(base: string, id: string): string {
  return `${base}/${encodeURIComponent(id)}`;
}

/**
 * The record a list page has open, kept in the address so that it can be linked, reloaded and left with Back. Inside a shell the selection is the `id` parameter of the route (`/invoices/:id`), and
 * choosing a record, or closing it (`undefined`), navigates to `base/<id>` or `base`. Outside a shell, as in the test of a page, it is plain state of the page.
 */
export function useSelectedRecord(
  base: string,
): readonly [string | undefined, (id: string | undefined) => void] {
  const route = use(RouteContext);
  const [local, setLocal] = useState<string | undefined>(undefined);
  const navigate = route?.navigate;
  const search = route?.search ?? "";
  // The filters of the list stay in the address while a record opens and closes.
  const select = useCallback(
    (id: string | undefined) => {
      if (navigate === undefined) {
        setLocal(id);
      } else {
        navigate(`${id === undefined ? base : recordPath(base, id)}${search}`);
      }
    },
    [navigate, base, search],
  );
  return [route === undefined ? local : route.params.id, select];
}

/**
 * A link to a record: a plain click calls `onSelect` (which opens the record, see `useSelectedRecord`), anything else (open in a new tab, copy the address) is an ordinary link to the record's address.
 * Without `onSelect` it links to a record of another page (the ticket a comment belongs to): a plain click moves there through the shell, without the query string of this page; outside a shell it is an ordinary link.
 * `variant` and `size` make it look like a `Button` of them (the name in a list row: `variant="ghost" size="sm"`); `className` is for an application's own code, the kit's screens do not use it.
 */
export function RecordLink(props: {
  readonly base: string;
  readonly id: string;
  readonly onSelect?: (() => void) | undefined;
  readonly variant?: LinkProps["variant"];
  readonly size?: LinkProps["size"];
  readonly className?: string | undefined;
  readonly children?: ReactNode;
}): ReactNode {
  const route = use(RouteContext);
  const { onSelect } = props;
  // The filters of the list stay with a record of the same page; a record of another page starts without them.
  const search = onSelect === undefined ? "" : (route?.search ?? "");
  const href = `${recordPath(props.base, props.id)}${search}`;
  const select =
    onSelect ??
    (route === undefined
      ? undefined
      : () => {
          route.navigate(href);
        });
  // The application's own class goes through the props of the contract's Link, as it does for every part.
  const own: LinkProps = props.className === undefined ? {} : { className: props.className };
  return (
    <Link
      href={href}
      variant={props.variant}
      size={props.size}
      {...own}
      onClick={(event) => {
        if (
          select !== undefined &&
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          event.preventDefault();
          select();
        }
      }}
    >
      {props.children}
    </Link>
  );
}

/**
 * The filters of a list page, kept in the query string of the address so that a filtered list can be linked, reloaded and left with Back, and the page's other state is not touched. `defaults` names the filters and their values when nothing is chosen
 * (a filter at its default value is left out of the address). The result is the current values and `update`, which changes some of them in one move (typing replaces the history entry, so Back leaves the page, not every letter). When the host does
 * not give the shell the query string, as in the test of a page, the filters are plain state.
 */
export function useSearchState<T extends Readonly<Record<string, string>>>(
  defaults: T,
): readonly [T, (patch: Partial<T>) => void] {
  const route = use(RouteContext);
  const [local, setLocal] = useState<Partial<T>>({});
  const own = useRef(route?.search);
  own.current = route?.search;
  // The pages' hooks share one record of the address they last wrote (see `RouteState.pending`).
  const latest = route?.pending ?? own;
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;
  const path = route?.path;
  const navigate = route?.navigate;
  const hosted = route?.search !== undefined;
  const update = useCallback(
    (patch: Partial<T>) => {
      if (!hosted || navigate === undefined || path === undefined) {
        setLocal((current) => ({ ...current, ...patch }));
        return;
      }
      const params = new URLSearchParams(latest.current ?? "");
      for (const [key, value] of Object.entries<string | undefined>(patch)) {
        if (value === undefined || value === defaultsRef.current[key]) {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      }
      const text = params.toString();
      const search = text === "" ? "" : `?${text}`;
      latest.current = search;
      navigate(`${path}${search}`, { replace: true });
    },
    [hosted, latest, navigate, path],
  );
  const params = new URLSearchParams(route?.search ?? "");
  const values: Record<string, string> = {};
  for (const key of Object.keys(defaults)) {
    values[key] = hosted ? (params.get(key) ?? defaults[key] ?? "") : (local[key] ?? defaults[key] ?? "");
  }
  return [values as T, update];
}

/**
 * Opens a create dialog when the page was reached through "+ Create" (`?new=1` in the address): `onRequest` runs once, and the mark is taken out of the address (the history entry is replaced), so a
 * reload or Back does not open it again. Outside a shell nothing asks.
 */
export function useCreateRequest(onRequest: () => void): void {
  const route = use(RouteContext);
  const [{ new: requested }, update] = useSearchState({ new: "" });
  const handler = useRef(onRequest);
  handler.current = onRequest;
  // Through the address (`?new=1`) when the host gives the query string, and through the shell when it does not.
  const viaShell = route?.createRequested === true;
  const clearCreate = route?.clearCreate;
  useEffect(() => {
    if (requested === "1") {
      update({ new: "" });
      handler.current();
    }
  }, [requested, update]);
  useEffect(() => {
    if (viaShell) {
      clearCreate?.();
      handler.current();
    }
  }, [viaShell, clearCreate]);
}
