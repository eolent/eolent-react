// The parts of an application's frame and of the controls that float over a page (plan docs/plans/design-system-seam.md, step DS1c): the header bar, the menu that is a drawer on a phone,
// the main area, a panel that opens from a button, a list to choose from, the messages that confirm an action. A screen says what each part is; the implementation decides how it looks. The
// default kit renders what the shell wrote before these parts existed, class for class, so a converted shell looks the same. Every class is written out in full (Tailwind reads the sources).
import { createContext, use, useId } from "react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn.ts";
import { Button, shows } from "./components.tsx";
import type { ButtonProps } from "./components.tsx";

/** A link that is invisible until it takes the focus, to jump over the header and the menu to the page (`<a>`, usually `href="#main"`). The first thing Tab reaches. */
export function SkipLink({ className, ...props }: ComponentProps<"a">): ReactNode {
  return (
    <a
      className={cn(
        "sr-only z-50 rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:ring-2 focus:ring-ring",
        className,
      )}
      {...props}
    />
  );
}

/** The frame of an application: the whole window, holding the skip link, the header, the body (menu and page) and what floats over them (`<div>`). */
export function AppFrame({ className, ...props }: ComponentProps<"div">): ReactNode {
  return (
    <div className={cn("flex min-h-screen flex-col bg-background text-foreground", className)} {...props} />
  );
}

export type AppHeaderProps = Omit<ComponentProps<"header">, "title" | "children"> & {
  /** The button that opens the menu on a narrow screen (an `AppNavToggle`), before the title. */
  readonly menuButton?: ReactNode;
  /** The product name. */
  readonly title: ReactNode;
  /** A second name beside the title, such as the tenant's; quiet, cut when it does not fit, and left out on a phone. Its full text is its tooltip. */
  readonly subtitle?: string | undefined;
  /** The controls at the end of the bar: "Go to", "+ Create", the person's menu. They wrap onto a new row when the bar is too narrow. */
  readonly actions?: ReactNode;
};

/** The header bar of the application (`<header>`, a banner): the menu button, the title and a subtitle at the start, the actions at the end. */
export function AppHeader({
  menuButton,
  title,
  subtitle,
  actions,
  className,
  ...props
}: AppHeaderProps): ReactNode {
  return (
    <header
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-3 py-2 md:px-4",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 items-center gap-2">
        {menuButton}
        <strong className="truncate">{title}</strong>
        {subtitle === undefined ? null : (
          <span className="hidden truncate text-muted-foreground sm:inline" title={subtitle}>
            {subtitle}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm md:gap-3">{actions}</div>
    </header>
  );
}

/** The button that opens and closes the menu where the menu is a drawer (below the `md` breakpoint; from there up the menu is always shown and the button is not). A `Button` with its props; the caller gives it `aria-expanded` and `aria-controls`. */
export function AppNavToggle({ className, ...props }: Omit<ButtonProps, "variant" | "size">): ReactNode {
  return <Button variant="outline" size="sm" className={cn("md:hidden", className)} {...props} />;
}

/** The part of the frame under the header: the menu (`AppNav`) beside the page (`AppMain`), filling the rest of the window (`<div>`). */
export function AppBody({ className, ...props }: ComponentProps<"div">): ReactNode {
  return <div className={cn("relative flex flex-1", className)} {...props} />;
}

export type AppNavProps = ComponentProps<"nav"> & {
  /** Whether the menu is open as a drawer over the page (on a narrow screen). From the `md` breakpoint up the menu is always shown beside the page, whatever this says. */
  readonly open: boolean;
  /** Called on a click on the backdrop that covers the page while the drawer is open. */
  readonly onClose?: (() => void) | undefined;
};

/** The application's menu (`<nav>`, name it with `aria-label`): beside the page from the `md` breakpoint up; below it hidden, or a drawer over the page with a backdrop while `open`. */
export function AppNav({ open, onClose, className, ...props }: AppNavProps): ReactNode {
  return (
    <>
      {open ? (
        <div aria-hidden="true" className="fixed inset-0 z-30 bg-foreground/30 md:hidden" onClick={onClose} />
      ) : null}
      <nav
        className={cn(
          "w-56 shrink-0 border-r border-border bg-background p-3",
          open
            ? "fixed inset-y-0 left-0 z-40 block overflow-y-auto shadow-lg md:static md:shadow-none"
            : "hidden md:block",
          className,
        )}
        {...props}
      />
    </>
  );
}

/** A short line at the top of the menu that is shown only while the menu is a drawer, such as who is signed in (the header says it from the `md` breakpoint up). `<p>`. */
export function AppNavNote({ className, ...props }: ComponentProps<"p">): ReactNode {
  return (
    <p className={cn("mb-2 truncate px-3 text-xs text-muted-foreground md:hidden", className)} {...props} />
  );
}

export type AppNavGroupProps = Omit<ComponentProps<"div">, "children"> & {
  /** The name of the group, shown above its entries; a group with a label is a `group` named by it. Left out for the entries that belong to no group (they come first). */
  readonly label?: string | undefined;
  /** The entries: `AppNavLink`s. */
  readonly children?: ReactNode;
};

/** A group of menu entries (`<div>` holding a `<ul>`), with its name above them when it has one. */
export function AppNavGroup({ label, children, className, ...props }: AppNavGroupProps): ReactNode {
  const headingId = useId();
  return (
    <div
      role={label === undefined ? undefined : "group"}
      aria-labelledby={label === undefined ? undefined : headingId}
      className={
        label === undefined && className === undefined
          ? undefined
          : cn(label !== undefined && "mt-4", className)
      }
      {...props}
    >
      {label === undefined ? null : (
        <p
          id={headingId}
          className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground"
        >
          {label}
        </p>
      )}
      <ul className="flex flex-col gap-1">{children}</ul>
    </div>
  );
}

export type AppNavLinkProps = ComponentProps<"a"> & {
  /** Whether the entry is the page shown now (`aria-current="page"`, and the default kit marks it). */
  readonly current?: boolean | undefined;
};

/** An entry of the menu: a list item holding a real link (`<li><a>`), so it can be opened in a new tab; the caller navigates on a plain click. Props go to the `<a>`. */
export function AppNavLink({ current = false, className, ...props }: AppNavLinkProps): ReactNode {
  return (
    <li>
      <a
        aria-current={current ? "page" : undefined}
        className={cn(
          "block rounded-md px-3 py-2 text-sm hover:bg-muted",
          current && "bg-muted font-medium",
          className,
        )}
        {...props}
      />
    </li>
  );
}

/** The page's area of the frame (`<main>`, usually `id="main"` with `tabIndex={-1}`, so the skip link and a move to a page can give it the focus; it shows no focus ring). */
export function AppMain({ className, ...props }: ComponentProps<"main">): ReactNode {
  return <main className={cn("min-w-0 flex-1 p-3 focus:outline-none md:p-6", className)} {...props} />;
}

/** A keyboard shortcut shown beside the label of a control ("Ctrl K"), as `<kbd>`; the default kit shows it from the `sm` breakpoint up only (a phone has no keyboard for it). The shortcut is also given to the control with `aria-keyshortcuts`. */
export function Kbd({ className, ...props }: ComponentProps<"kbd">): ReactNode {
  return (
    <kbd
      className={cn(
        "hidden rounded border border-border px-1 text-[10px] text-muted-foreground sm:inline",
        className,
      )}
      {...props}
    />
  );
}

export type UserButtonProps = Omit<ButtonProps, "variant" | "size" | "children"> & {
  /** Up to two letters for the avatar. */
  readonly initials: string;
  /** The person's name, shown beside the avatar from the `sm` breakpoint up and cut when it is long. */
  readonly name: string;
};

/** The button of the signed-in person in the header: an avatar with initials and the name. Both are hidden from assistive technology, so the button is named by its `aria-label`, or by `name` when none is given. A `Button` with its props. */
export function UserButton({ initials, name, "aria-label": label, ...props }: UserButtonProps): ReactNode {
  return (
    <Button variant="outline" size="sm" aria-label={label ?? name} {...props}>
      <span
        aria-hidden="true"
        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[10px] font-medium"
      >
        {initials}
      </span>
      <span aria-hidden="true" className="hidden max-w-40 truncate sm:inline">
        {name}
      </span>
    </Button>
  );
}

/** What a floating panel or list is placed against: the button that opens a `PopoverPanel`, or the field of a `Listbox` that floats (`<div>`, no look of its own). */
export function Popover({ className, ...props }: ComponentProps<"div">): ReactNode {
  return <div className={cn("relative", className)} {...props} />;
}

/** A panel that floats under its `Popover`, aligned to its end edge, over the page (`<div>`); its children are under each other with the `md` gap. It is not a dialog: the caller gives it a role (`group`) and a name and closes it (Escape, a click outside). */
export function PopoverPanel({ className, ...props }: ComponentProps<"div">): ReactNode {
  return (
    <div
      className={cn(
        "absolute right-0 z-40 mt-2 flex w-64 max-w-[calc(100vw-1.5rem)] flex-col gap-3 rounded-md border border-border bg-background p-3 text-sm shadow-lg",
        className,
      )}
      {...props}
    />
  );
}

/** A row of controls in a `PopoverPanel`, set apart from what is above it by a line (`<div>`); the controls wrap when they do not fit. */
export function PopoverSection({ className, ...props }: ComponentProps<"div">): ReactNode {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-2 border-t border-border pt-3", className)}
      {...props}
    />
  );
}

const ListboxFloating = createContext(false);

export type ListboxProps = ComponentProps<"ul"> & {
  /** `true`: the list floats under the field it belongs to, over the page, as wide as its `Popover` (a combobox's matches). Left out: the list is in the flow, such as in a dialog. */
  readonly floating?: boolean | undefined;
};

/** A list to choose one entry from (`<ul role="listbox">`; name it with `aria-label`); a long list scrolls. The entries are `ListboxOption`s. The keyboard is the caller's: a combobox keeps the focus in its field and points at the active option with `aria-activedescendant`. */
export function Listbox({ floating = false, className, ...props }: ListboxProps): ReactNode {
  return (
    <ListboxFloating value={floating}>
      <ul
        role="listbox"
        className={cn(
          floating
            ? "absolute left-0 top-full z-10 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-card p-1 shadow-md"
            : "flex max-h-72 flex-col gap-1 overflow-y-auto",
          className,
        )}
        {...props}
      />
    </ListboxFloating>
  );
}

export type ListboxOptionProps = ComponentProps<"li"> & {
  /** The option the keyboard or the mouse is on now (the one Enter chooses); the default kit shows it. */
  readonly active?: boolean | undefined;
  /** The chosen option (`aria-selected="true"`); the default kit shows it in a stronger weight. */
  readonly selected?: boolean | undefined;
  /** Quiet text after the label, such as a record's number. */
  readonly detail?: ReactNode;
  /** Quiet text at the end of the row, such as the group of a page. */
  readonly meta?: ReactNode;
};

/** An entry of a `Listbox` (`<li role="option">`): the label (the children), and the `detail` and `meta` texts when given. It takes the props of `<li>` (an `id` for `aria-activedescendant`, the mouse handlers). */
export function ListboxOption({
  active = false,
  selected = false,
  detail,
  meta,
  className,
  children,
  ...props
}: ListboxOptionProps): ReactNode {
  const floating = use(ListboxFloating);
  if (floating) {
    return (
      <li
        role="option"
        aria-selected={selected}
        className={cn(
          "cursor-pointer rounded px-2 py-1.5 text-sm",
          active && "bg-muted",
          selected && "font-medium",
          className,
        )}
        {...props}
      >
        {children}
        {!shows(detail) ? null : (
          <span className="ml-2 text-xs font-normal text-muted-foreground">{detail}</span>
        )}
        {!shows(meta) ? null : <span className="ml-2 text-xs text-muted-foreground">{meta}</span>}
      </li>
    );
  }
  return (
    <li
      role="option"
      aria-selected={selected}
      className={cn(
        "flex cursor-pointer items-baseline justify-between gap-3 rounded-md px-3 py-2 text-sm",
        active ? "bg-muted" : "hover:bg-muted/60",
        selected && "font-medium",
        className,
      )}
      {...props}
    >
      <span>
        {children}
        {!shows(detail) ? null : (
          <span className="ml-2 text-xs font-normal text-muted-foreground">{detail}</span>
        )}
      </span>
      {!shows(meta) ? null : <span className="text-xs text-muted-foreground">{meta}</span>}
    </li>
  );
}

/** Controls that float over the page in the bottom end corner of the window, beside each other with the `sm` gap, such as a sample's switches of the language and the theme (`<div>`, the props of `<div>`). */
export function CornerActions({ className, ...props }: ComponentProps<"div">): ReactNode {
  return <div className={cn("fixed bottom-3 right-3 flex gap-2", className)} {...props} />;
}

/** Where the messages that confirm an action appear, over the page at the bottom of the window (`<div>`; the caller makes it a live region with `aria-live="polite"`). The messages are `Toast`s, newest last. */
export function ToastRegion({ className, ...props }: ComponentProps<"div">): ReactNode {
  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:items-end",
        className,
      )}
      {...props}
    />
  );
}

export type ToastProps = ComponentProps<"div"> & {
  /** `success` (the default): something was done ("Saved"); `info`: something to know; `error`: something the user asked for was refused (it is set apart as a failure, the way a destructive `Alert` is). */
  readonly tone?: "success" | "info" | "error";
};

/** A short message in a `ToastRegion`: its text and its buttons (an action such as "Undo", and Close; `Button size="xs"`) in a row (`<div>`). */
export function Toast({ tone = "success", className, ...props }: ToastProps): ReactNode {
  return (
    <div
      className={cn(
        "pointer-events-auto flex max-w-sm items-center gap-3 rounded-md border border-border bg-card px-4 py-3 text-sm text-card-foreground shadow-lg",
        tone === "success" && "border-l-4 border-l-primary",
        tone === "error" && "border-l-4 border-l-destructive",
        className,
      )}
      {...props}
    />
  );
}
