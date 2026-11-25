import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Dialog, Input, cn } from "@eolent/ui";
import { useT } from "./i18n.tsx";

/** A page the palette can go to. */
export interface PaletteEntry {
  readonly id: string;
  readonly label: string;
  /** The heading of the menu section the page is in, shown after the name. */
  readonly group?: string | undefined;
  readonly path: string;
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
  readonly onClose: () => void;
  readonly onChoose: (path: string) => void;
}): ReactNode {
  const t = useT();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const matches = useMemo(() => {
    const wanted = fold(query.trim());
    return props.entries.filter(
      (entry) => wanted === "" || fold(`${entry.label} ${entry.group ?? ""}`).includes(wanted),
    );
  }, [props.entries, query]);
  useEffect(() => {
    if (props.open) {
      setQuery("");
      setActive(0);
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
  return (
    <Dialog open={props.open} title={t("shell.palette.title")} onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        <Input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={current === undefined ? undefined : `${listId}-${current.id}`}
          aria-label={t("shell.palette.placeholder")}
          placeholder={t("shell.palette.placeholder")}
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
          aria-label={t("shell.palette.title")}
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
              <span>{entry.label}</span>
              {entry.group === undefined ? null : (
                <span className="text-xs text-muted-foreground">{entry.group}</span>
              )}
            </li>
          ))}
        </ul>
        {matches.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("shell.palette.empty")}</p>
        ) : null}
      </div>
    </Dialog>
  );
}
