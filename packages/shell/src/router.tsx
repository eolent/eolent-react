import { createContext, useCallback, useContext, useState } from "react";
import type { ReactNode } from "react";

interface RouteState {
  /** The path of the page being shown. */
  readonly path: string;
  /** The values of the parameters of the route that serves it. */
  readonly params: Readonly<Record<string, string>>;
  /** Moves to another path of the application. */
  readonly navigate: (path: string) => void;
}

const RouteContext = createContext<RouteState | undefined>(undefined);

/** Gives the pages the path, the parameters of their route and `navigate`. The shell renders it around the page; a test of a page may render it too. */
export function RouteProvider(props: {
  readonly path: string;
  readonly params: Readonly<Record<string, string>>;
  readonly navigate: (path: string) => void;
  readonly children?: ReactNode;
}): ReactNode {
  return <RouteContext.Provider value={props}>{props.children}</RouteContext.Provider>;
}

/** The values of the parameters of the current route (`{ id }` for `/invoices/:id`); empty outside a shell. */
export function useRouteParams(): Readonly<Record<string, string>> {
  return useContext(RouteContext)?.params ?? {};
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
  const route = useContext(RouteContext);
  const [local, setLocal] = useState<string | undefined>(undefined);
  const navigate = route?.navigate;
  const select = useCallback(
    (id: string | undefined) => {
      if (navigate === undefined) {
        setLocal(id);
      } else {
        navigate(id === undefined ? base : recordPath(base, id));
      }
    },
    [navigate, base],
  );
  return [route === undefined ? local : route.params.id, select];
}

/** A link to a record: a plain click calls `onSelect` (which opens the record, see `useSelectedRecord`), anything else (open in a new tab, copy the address) is an ordinary link to the record's address. */
export function RecordLink(props: {
  readonly base: string;
  readonly id: string;
  readonly onSelect: () => void;
  readonly className?: string | undefined;
  readonly children?: ReactNode;
}): ReactNode {
  return (
    <a
      href={recordPath(props.base, props.id)}
      className={props.className}
      onClick={(event) => {
        if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
          event.preventDefault();
          props.onSelect();
        }
      }}
    >
      {props.children}
    </a>
  );
}
