import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { AuthUser } from "@eolent/core";
import { Button, Popover, PopoverPanel, PopoverSection, Text, UserButton } from "@eolent/ui";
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
    <Popover
      ref={rootRef}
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
      <UserButton
        ref={buttonRef}
        initials={initialsOf(display)}
        name={display}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t("shell.user.menu", { name: display })}
        onClick={() => {
          setOpen((value) => !value);
        }}
      />
      {open ? (
        <PopoverPanel id={panelId} role="group" aria-label={t("shell.user.menu", { name: display })}>
          <div>
            <Text weight="medium" truncate title={display}>
              {display}
            </Text>
            {props.user.email === undefined || props.user.email === display ? null : (
              <Text tone="muted" truncate>
                {props.user.email}
              </Text>
            )}
            {props.tenantName === undefined ? null : (
              <Text tone="muted" truncate>
                {t("shell.user.tenant", { name: props.tenantName })}
              </Text>
            )}
          </div>
          {props.children === undefined || props.children === null ? null : (
            <PopoverSection>{props.children}</PopoverSection>
          )}
          {props.onSignOut === undefined ? null : (
            <Button variant="outline" size="sm" onClick={props.onSignOut}>
              {t("shell.signOut")}
            </Button>
          )}
        </PopoverPanel>
      ) : null}
    </Popover>
  );
}
