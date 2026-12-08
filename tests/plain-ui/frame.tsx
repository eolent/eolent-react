// The frame of an application in the plain kit: what the shell needs from an implementation (the menu that is a drawer on a phone, the person's menu, the lists to choose from, the
// toasts). The phone layout is styles.css's: the menu is hidden below its breakpoint unless it is open, and the toggle is hidden above it.
import { createContext, use, useId } from "react";
import type { ReactNode } from "react";
import { cn, shows } from "./base.ts";
import { Button } from "./parts.tsx";
import type {
  AppHeaderProps,
  AppNavGroupProps,
  AppNavLinkProps,
  AppNavProps,
  ListboxOptionProps,
  ListboxProps,
  PropsOf,
  ToastProps,
  UserButtonProps,
} from "./types.ts";

export function SkipLink({ className, ...props }: PropsOf<"SkipLink">): ReactNode {
  return <a className={cn("plain-skip", className)} {...props} />;
}

export function AppFrame({ className, ...props }: PropsOf<"AppFrame">): ReactNode {
  return <div className={cn("plain-frame", className)} {...props} />;
}

export function AppHeader({
  menuButton,
  title,
  subtitle,
  actions,
  className,
  ...props
}: AppHeaderProps): ReactNode {
  return (
    <header className={cn("plain-header", className)} {...props}>
      <div className="plain-header-start">
        {menuButton}
        <strong>{title}</strong>
        {subtitle === undefined ? null : (
          <span className="plain-subtitle plain-muted" title={subtitle}>
            {subtitle}
          </span>
        )}
      </div>
      <div className="plain-header-actions">{actions}</div>
    </header>
  );
}

export function AppNavToggle({ className, ...props }: PropsOf<"AppNavToggle">): ReactNode {
  return <Button variant="outline" size="sm" className={cn("plain-nav-toggle", className)} {...props} />;
}

export function AppBody({ className, ...props }: PropsOf<"AppBody">): ReactNode {
  return <div className={cn("plain-body", className)} {...props} />;
}

export function AppNav({ open, onClose, className, ...props }: AppNavProps): ReactNode {
  return (
    <>
      {open ? <div aria-hidden="true" className="plain-backdrop" onClick={onClose} /> : null}
      <nav className={cn("plain-nav", className)} data-open={open ? "" : undefined} {...props} />
    </>
  );
}

export function AppNavNote({ className, ...props }: PropsOf<"AppNavNote">): ReactNode {
  return <p className={cn("plain-nav-note plain-muted", className)} {...props} />;
}

export function AppNavGroup({ label, children, className, ...props }: AppNavGroupProps): ReactNode {
  const headingId = useId();
  return (
    <div
      role={label === undefined ? undefined : "group"}
      aria-labelledby={label === undefined ? undefined : headingId}
      className={className}
      {...props}
    >
      {label === undefined ? null : (
        <p id={headingId} className="plain-nav-label plain-muted">
          {label}
        </p>
      )}
      <ul className="plain-list">{children}</ul>
    </div>
  );
}

export function AppNavLink({ current = false, className, ...props }: AppNavLinkProps): ReactNode {
  return (
    <li>
      <a aria-current={current ? "page" : undefined} className={cn("plain-nav-link", className)} {...props} />
    </li>
  );
}

export function AppMain({ className, ...props }: PropsOf<"AppMain">): ReactNode {
  return <main className={cn("plain-main", className)} {...props} />;
}

export function Kbd({ className, ...props }: PropsOf<"Kbd">): ReactNode {
  return <kbd className={cn("plain-kbd", className)} {...props} />;
}

export function UserButton({ initials, name, "aria-label": label, ...props }: UserButtonProps): ReactNode {
  return (
    <Button variant="outline" size="sm" aria-label={label ?? name} {...props}>
      <span aria-hidden="true" className="plain-initials">
        {initials}
      </span>
      <span aria-hidden="true" className="plain-user-name">
        {name}
      </span>
    </Button>
  );
}

export function Popover({ className, ...props }: PropsOf<"Popover">): ReactNode {
  return <div className={cn("plain-popover", className)} {...props} />;
}

export function PopoverPanel({ className, ...props }: PropsOf<"PopoverPanel">): ReactNode {
  return <div className={cn("plain-popover-panel", className)} {...props} />;
}

export function PopoverSection({ className, ...props }: PropsOf<"PopoverSection">): ReactNode {
  return <div className={cn("plain-popover-section", className)} {...props} />;
}

const Floating = createContext(false);

export function Listbox({ floating = false, className, ...props }: ListboxProps): ReactNode {
  return (
    <Floating value={floating}>
      <ul
        role="listbox"
        className={cn("plain-listbox", floating && "plain-floating", className)}
        {...props}
      />
    </Floating>
  );
}

export function ListboxOption({
  active = false,
  selected = false,
  detail,
  meta,
  className,
  children,
  ...props
}: ListboxOptionProps): ReactNode {
  // The floating list of a combobox is one line per option; the list in the flow (the palette) puts the meta at the end of the row. Both are the same option to assistive technology.
  const floating = use(Floating);
  return (
    <li
      role="option"
      aria-selected={selected}
      data-active={active ? "" : undefined}
      className={cn("plain-option", className)}
      {...props}
    >
      {children}
      {shows(detail) ? <span className="plain-muted"> {detail}</span> : null}
      {shows(meta) ? <span className={cn("plain-muted", !floating && "plain-meta")}> {meta}</span> : null}
    </li>
  );
}

export function ToastRegion({ className, ...props }: PropsOf<"ToastRegion">): ReactNode {
  return <div className={cn("plain-toasts", className)} {...props} />;
}

export function Toast({ tone = "success", className, ...props }: ToastProps): ReactNode {
  return <div className={cn("plain-toast", className)} data-tone={tone} {...props} />;
}

export function CornerActions({ className, ...props }: PropsOf<"CornerActions">): ReactNode {
  return <div className={cn("plain-corner", className)} {...props} />;
}
