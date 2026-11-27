import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { AuthUser } from "@eolent/core";
import { Button, cn } from "@eolent/ui";
import { useT } from "./i18n.tsx";

/** Up to two letters for the avatar: the first letters of the first two words of the name, or the first letter of the address or the subject. */
export function initialsOf(text: string): string {
  const words = text
    .trim()
    .split(/[\s@._-]+/)
    .filter((word) => word.length > 0);
  const letters = words.length > 1 ? [words[0], words[1]] : [words[0]];
  return letters
    .map((word) => (word === undefined ? "" : (Array.from(word)[0] ?? "")))
    .join("")
    .toLocaleUpperCase();
}

/**
 * The person's menu in the header: an avatar button with the name (the name only from a small screen up), and a panel with who is signed in, the tenant, the application's own controls (language, theme) and Sign out.
 * A disclosure, not an ARIA menu: the panel holds ordinary controls. It closes with Escape (focus returns to the button), with a click outside it, and when focus leaves it.
 */
export function UserMenu(props: {
  readonly user: AuthUser;
  /** The tenant's display name, when the backend gave one. */
  readonly tenantName?: string | undefined;
  /** The application's own preference controls (language, theme). */
  readonly children?: ReactNode;
  readonly onSignOut?: (() => void) | undefined;
}): ReactNode {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const display = props.user.name ?? props.user.email ?? props.user.subject;
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent): void => {
      // Escape that something else has handled (a dialog above, the palette) is not the menu's; the event is not stopped, so those handlers still see it.
      if (event.key === "Escape" && !event.defaultPrevented) {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent): void => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target) !== true) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);
  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        // Tabbing out of the panel closes it; a move inside it, or to the button, does not.
        if (
          open &&
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setOpen(false);
        }
      }}
    >
      <Button
        ref={buttonRef}
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t("shell.user.menu", { name: display })}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[10px] font-medium"
        >
          {initialsOf(display)}
        </span>
        <span aria-hidden="true" className="hidden max-w-40 truncate sm:inline">
          {display}
        </span>
      </Button>
      {open ? (
        <div
          id={panelId}
          role="group"
          aria-label={t("shell.user.menu", { name: display })}
          className={cn(
            "absolute right-0 z-40 mt-2 flex w-64 max-w-[calc(100vw-1.5rem)] flex-col gap-3 rounded-md border border-border bg-background p-3 text-sm shadow-lg",
          )}
        >
          <div className="min-w-0">
            <p className="truncate font-medium" title={display}>
              {display}
            </p>
            {props.user.email === undefined || props.user.email === display ? null : (
              <p className="truncate text-muted-foreground">{props.user.email}</p>
            )}
            {props.tenantName === undefined ? null : (
              <p className="truncate text-muted-foreground">
                {t("shell.user.tenant", { name: props.tenantName })}
              </p>
            )}
          </div>
          {props.children === undefined || props.children === null ? null : (
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              {props.children}
            </div>
          )}
          {props.onSignOut === undefined ? null : (
            <Button variant="outline" size="sm" onClick={props.onSignOut}>
              {t("shell.signOut")}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
