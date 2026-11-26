import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import type { SearchDefinition, SearchResult } from "@eolent/core";
import { Dialog, Input, cn } from "@eolent/ui";
import { useT } from "./i18n.tsx";

/** A page the palette can go to. */
export interface PaletteEntry {
  readonly id: string;
  readonly label: string;
  /** The heading of the menu section the page is in, shown after the name. */
  readonly group?: string | undefined;
  readonly path: string;
  /** A second, quieter line of a record (its number or e-mail). */
  readonly detail?: string | undefined;
}

/** How many characters the user types before the records are searched, and how long the box rests before the request goes out. */
const minimumQuery = 2;
const searchDelay = 250;
const noSearches: readonly SearchDefinition[] = [];

interface Found {
  readonly state: "loading" | "done" | "failed";
  readonly items: readonly SearchResult[];
}

/** Runs one record search while the palette is open: it waits a moment after the last key, stops the request the user typed past, and reports to the palette (renders nothing). */
function Searcher(props: {
  readonly definition: SearchDefinition;
  readonly query: string;
  readonly report: (id: string, found: Found | undefined) => void;
}): ReactNode {
  const search = props.definition.useSearch();
  const { query, report } = props;
  const { id } = props.definition;
  useEffect(() => {
    if (query.length < minimumQuery) {
      report(id, undefined);
      return undefined;
    }
    const controller = new AbortController();
    report(id, { state: "loading", items: [] });
    const timer = setTimeout(() => {
      search(query, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) {
            report(id, { state: "done", items });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            report(id, { state: "failed", items: [] });
          }
        });
    }, searchDelay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, search, id, report]);
  return null;
}

/** Letters without accents, in lower case, so that "faktury" finds "Faktury" and "zakaznici" finds "Zákazníci". */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * "Go to": a dialog with a search box and the pages the caller may open, for the keyboard (Ctrl or Cmd + K opens it from the shell). Typing narrows the list, the arrow keys move, Enter goes, Escape closes.
 * The list is the menu, so a page the caller may not open is not in it.
 */
export function CommandPalette(props: {
  readonly open: boolean;
  readonly entries: readonly PaletteEntry[];
  /** The searches of records (companies, invoices) whose results follow the pages; none means pages only. */
  readonly searches?: readonly SearchDefinition[];
  /** Other texts for the same list (the "+ Create" menu is a palette of its own): the title, the box's label and the empty message, as localization keys. */
  readonly texts?: { readonly title: string; readonly placeholder: string; readonly empty: string };
  readonly onClose: () => void;
  readonly onChoose: (path: string) => void;
}): ReactNode {
  const t = useT();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const searches = props.searches ?? noSearches;
  const [found, setFound] = useState<Readonly<Record<string, Found>>>({});
  const report = useCallback((id: string, result: Found | undefined) => {
    setFound((previous) => {
      if (result === undefined) {
        return id in previous
          ? Object.fromEntries(Object.entries(previous).filter(([key]) => key !== id))
          : previous;
      }
      return { ...previous, [id]: result };
    });
  }, []);
  const wantedRecords = query.trim();
  const matches = useMemo(() => {
    const wanted = fold(wantedRecords);
    const pages = props.entries.filter(
      (entry) => wanted === "" || fold(`${entry.label} ${entry.group ?? ""}`).includes(wanted),
    );
    const records = searches.flatMap((definition) =>
      (found[definition.id]?.items ?? []).map((item) => ({
        id: `${definition.id}:${item.id}`,
        label: item.label,
        detail: item.detail,
        group: t(definition.label),
        path: item.path,
      })),
    );
    return [...pages, ...records];
  }, [props.entries, wantedRecords, found, searches, t]);
  const searching = Object.values(found).some((entry) => entry.state === "loading");
  const failed = Object.values(found).some((entry) => entry.state === "failed");
  useEffect(() => {
    if (props.open) {
      setQuery("");
      setActive(0);
      setFound({});
      // The dialog opens in an effect of its own; the box takes focus after it.
      queueMicrotask(() => input.current?.focus());
    }
  }, [props.open]);
  const choose = (entry: PaletteEntry | undefined): void => {
    if (entry !== undefined) {
      props.onClose();
      props.onChoose(entry.path);
    }
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (matches.length === 0 ? 0 : (index + 1) % matches.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (matches.length === 0 ? 0 : (index - 1 + matches.length) % matches.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(matches[active]);
    }
  };
  const current = matches[active];
  const placeholder = t(
    props.texts?.placeholder ??
      (searches.length === 0 ? "shell.palette.placeholder" : "shell.palette.placeholderRecords"),
  );
  const title = t(props.texts?.title ?? "shell.palette.title");
  return (
    <Dialog open={props.open} title={title} onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        {props.open
          ? searches.map((definition) => (
              <Searcher key={definition.id} definition={definition} query={wantedRecords} report={report} />
            ))
          : null}
        <Input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={current === undefined ? undefined : `${listId}-${current.id}`}
          aria-label={placeholder}
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        <ul
          id={listId}
          role="listbox"
          aria-label={title}
          className="flex max-h-72 flex-col gap-1 overflow-y-auto"
        >
          {matches.map((entry, index) => (
            <li
              key={entry.id}
              id={`${listId}-${entry.id}`}
              role="option"
              aria-selected={index === active}
              className={cn(
                "flex cursor-pointer items-baseline justify-between gap-3 rounded-md px-3 py-2 text-sm",
                index === active ? "bg-muted font-medium" : "hover:bg-muted/60",
              )}
              onMouseMove={() => {
                setActive(index);
              }}
              onClick={() => {
                choose(entry);
              }}
            >
              <span>
                {entry.label}
                {entry.detail === undefined || entry.detail === "" ? null : (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">{entry.detail}</span>
                )}
              </span>
              {entry.group === undefined ? null : (
                <span className="text-xs text-muted-foreground">{entry.group}</span>
              )}
            </li>
          ))}
        </ul>
        <div aria-live="polite" className="text-sm text-muted-foreground">
          {searching ? <p>{t("shell.palette.searching")}</p> : null}
          {failed ? <p>{t("shell.palette.failed")}</p> : null}
          {matches.length === 0 && !searching ? (
            <p>
              {t(
                props.texts?.empty ??
                  (searches.length === 0 ? "shell.palette.empty" : "shell.palette.emptyRecords"),
              )}
            </p>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
