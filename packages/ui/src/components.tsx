import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { useEffect, useId, useRef } from "react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn.ts";
import type { Gap } from "./layout.tsx";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

export const buttonVariants = cva(
  `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 ${focusRing}`,
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input bg-background text-foreground hover:bg-muted",
        ghost: "text-foreground hover:bg-muted",
      },
      size: { default: "h-9 px-4 py-2", sm: "h-8 px-3 text-xs", xs: "h-6 px-2 text-xs", lg: "h-10 px-6" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps): ReactNode {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export type InputProps = ComponentProps<"input"> & {
  /** A box for a number (an amount, a quantity): the default kit aligns the digits to the end and gives them equal widths, so the numbers of a column line up. */
  readonly numeric?: boolean | undefined;
};

export function Input({ numeric = false, className, ...props }: InputProps): ReactNode {
  return (
    <input
      className={cn(
        `flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive ${focusRing}`,
        numeric && "text-right tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: ComponentProps<"label">): ReactNode {
  return <label className={cn("text-sm font-medium leading-none", className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">): ReactNode {
  return (
    <div
      className={cn("rounded-lg border border-border bg-card text-card-foreground shadow-sm", className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: ComponentProps<"div">): ReactNode {
  return <div className={cn("flex flex-col gap-1.5 p-6", className)} {...props} />;
}

/** The title of a card. It is a level 3 heading unless the page says otherwise: the main card of a page passes `as="h1"` (the page's one `h1`), the card of a record that opens under it `as="h2"`. */
export function CardTitle({
  className,
  as: Heading = "h3",
  ...props
}: ComponentProps<"h3"> & { readonly as?: "h1" | "h2" | "h3" }): ReactNode {
  return <Heading className={cn("text-lg font-semibold leading-none", className)} {...props} />;
}

export function CardContent({ className, ...props }: ComponentProps<"div">): ReactNode {
  return <div className={cn("p-6 pt-0", className)} {...props} />;
}

export const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        success: "bg-success text-success-foreground",
        outline: "border border-border",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export type BadgeProps = ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps): ReactNode {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export const alertVariants = cva("relative w-full rounded-lg border p-4 text-sm", {
  variants: {
    variant: {
      default: "border-border bg-background text-foreground",
      destructive: "border-destructive/50 text-destructive",
    },
  },
  defaultVariants: { variant: "default" },
});

export type AlertProps = ComponentProps<"div"> & VariantProps<typeof alertVariants>;

/** A message block; `role="alert"` for a destructive one so assistive technology announces it, `status` otherwise. */
export function Alert({ className, variant, role, ...props }: AlertProps): ReactNode {
  return (
    <div
      role={role ?? (variant === "destructive" ? "alert" : "status")}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }: ComponentProps<"h5">): ReactNode {
  return <h5 className={cn("mb-1 font-medium leading-none", className)} {...props} />;
}

/** Whether a slot holds something to show: `undefined`, `null`, a boolean (what `condition && <Button />` gives) and the empty string show nothing, so the part leaves out the slot's frame too. */
export function shows(node: ReactNode): boolean {
  return node !== undefined && node !== null && typeof node !== "boolean" && node !== "";
}

// The space before the action of an AlertDescription, by step of the spacing scale (Tailwind's 1, 2, 3, 4 and 6, as the gaps of layout.tsx).
const actionGapClasses: Readonly<Record<Gap, string>> = {
  xs: "ml-1",
  sm: "ml-2",
  md: "ml-3",
  lg: "ml-4",
  xl: "ml-6",
};

export type AlertDescriptionProps = ComponentProps<"div"> & {
  /** A control after the text, on the same line while it fits (a "Copy" button after a reference, "Load the current version" after the sentence). */
  readonly action?: ReactNode;
  /** The space between the text and the action, a step of the spacing scale; `sm` unless given. */
  readonly actionGap?: Gap;
};

export function AlertDescription({
  action,
  actionGap = "sm",
  className,
  children,
  ...props
}: AlertDescriptionProps): ReactNode {
  return (
    <div className={cn("text-sm opacity-90", className)} {...props}>
      {children}
      {!shows(action) ? null : <span className={actionGapClasses[actionGap]}>{action}</span>}
    </div>
  );
}

/** The buttons of an `Alert` under its text, such as "Try again" (`<div>`). */
export function AlertActions({ className, ...props }: ComponentProps<"div">): ReactNode {
  return <div className={cn("pt-3", className)} {...props} />;
}

export function Skeleton({ className, ...props }: ComponentProps<"div">): ReactNode {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />;
}

/** A spinner with an accessible label (already localized text, passed by the caller). It takes no children: the label is its only content. */
export function Spinner({
  label,
  className,
  ...props
}: Omit<ComponentProps<"span">, "children"> & { readonly label: string }): ReactNode {
  return (
    <span role="status" className={cn("inline-flex items-center gap-2", className)} {...props}>
      <span
        aria-hidden="true"
        className="size-4 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent"
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Table({ className, ...props }: ComponentProps<"table">): ReactNode {
  return (
    <div className="relative w-full overflow-auto">
      <table className={cn("w-full caption-bottom text-sm", className)} {...props} />
    </div>
  );
}

/** What a list shows when it has nothing: a sentence and, when the user may add the first record, the button for it. */
export function EmptyState({
  className,
  action,
  children,
}: {
  readonly className?: string | undefined;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-md border border-dashed border-border p-8 text-center",
        className,
      )}
    >
      <p className="text-sm text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}

export function TableHeader({ className, ...props }: ComponentProps<"thead">): ReactNode {
  return <thead className={cn("[&_tr]:border-b", className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<"tbody">): ReactNode {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<"tr">): ReactNode {
  return (
    <tr className={cn("border-b border-border transition-colors hover:bg-muted/50", className)} {...props} />
  );
}

export function TableHead({ className, ...props }: ComponentProps<"th">): ReactNode {
  return (
    <th
      className={cn("h-10 px-3 text-left align-middle text-xs font-medium text-muted-foreground", className)}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: ComponentProps<"td">): ReactNode {
  return <td className={cn("p-3 align-middle", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">): ReactNode {
  return (
    <textarea
      className={cn(
        `flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive ${focusRing}`,
        className,
      )}
      {...props}
    />
  );
}

/** A native `<select>` in the style of the kit: the options are its children (`<option>`), so the browser's own keyboard and screen reader support stay. */
export function Select({ className, ...props }: ComponentProps<"select">): ReactNode {
  return (
    <select
      className={cn(
        `flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive ${focusRing}`,
        className,
      )}
      {...props}
    />
  );
}

/**
 * A labelled form field: the label, the control (the child, which must have the `id` that `htmlFor` names), a help text and the error of the field. The error is announced (`role="alert"`) and
 * linked to the control through `aria-describedby` by the caller (`${htmlFor}-error`, `${htmlFor}-help`). Texts are passed in already localized.
 */
export function FormField({
  htmlFor,
  label,
  help,
  error,
  required,
  wide,
  className,
  children,
}: {
  readonly htmlFor: string;
  readonly label: string;
  readonly help?: string | undefined;
  readonly error?: string | undefined;
  /** Marks the label with an asterisk drawn by CSS, so the label's text stays the name alone; the control itself carries `required` for assistive technology. */
  readonly required?: boolean | undefined;
  /** Inside a `Columns`, the field takes a whole row (a long text in a form of two columns). */
  readonly wide?: boolean | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <div className={cn("flex flex-col gap-1.5", wide === true && "col-span-full", className)}>
      <Label
        htmlFor={htmlFor}
        className={required === true ? "after:ml-0.5 after:text-destructive after:content-['*']" : undefined}
      >
        {label}
      </Label>
      {children}
      {help === undefined ? null : (
        <p id={`${htmlFor}-help`} className="text-xs text-muted-foreground">
          {help}
        </p>
      )}
      {error === undefined ? null : (
        <p id={`${htmlFor}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Tabs: a controlled tab list with the roles and the keyboard behaviour of the ARIA pattern: the arrow keys, Home and End move the focus to the next tab and select it. Only the selected tab names its panel
 * (`aria-controls`), because only that panel is rendered; the ids carry a prefix of their own so two tab lists on a page do not clash. The panel is the child.
 */
export function Tabs({
  tabs,
  value,
  onValueChange,
  label,
  children,
}: {
  readonly tabs: readonly { readonly id: string; readonly label: string }[];
  readonly value: string;
  readonly onValueChange: (id: string) => void;
  readonly label: string;
  readonly children?: ReactNode;
}): ReactNode {
  const prefix = useId();
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const select = (index: number): void => {
    const next = tabs[(index + tabs.length) % tabs.length];
    if (next !== undefined) {
      onValueChange(next.id);
      refs.current.get(next.id)?.focus();
    }
  };
  return (
    <div>
      <div role="tablist" aria-label={label} className="flex gap-1 border-b border-border">
        {tabs.map((tab, index) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                if (element === null) {
                  refs.current.delete(tab.id);
                } else {
                  refs.current.set(tab.id, element);
                }
              }}
              type="button"
              role="tab"
              id={`${prefix}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={selected ? `${prefix}-panel` : undefined}
              tabIndex={selected ? 0 : -1}
              className={cn(
                `-mb-px border-b-2 px-3 py-2 text-sm font-medium ${focusRing}`,
                selected
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
              onClick={() => {
                onValueChange(tab.id);
              }}
              onKeyDown={(event) => {
                const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[
                  event.key
                ];
                if (target !== undefined) {
                  event.preventDefault();
                  select(target);
                }
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${prefix}-panel`} aria-labelledby={`${prefix}-tab-${value}`} className="pt-4">
        {children}
      </div>
    </div>
  );
}

/**
 * A modal dialog on the native `<dialog>` element: focus handling, Escape and the backdrop are the browser's. `onClose` is called when the user closes it (Escape, or a form with `method="dialog"`
 * inside it), and the caller **must set `open` to false in it**: the component does not keep a state of its own, so a caller that ignores `onClose` is left with `open` true on a closed dialog.
 * A close that the caller causes by setting `open` to false is not reported.
 */
export function Dialog({
  open,
  onClose,
  title,
  dismissible = true,
  children,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  /** False while the dialog must not be closed (a request is running): the Escape key is ignored. */
  readonly dismissible?: boolean;
  readonly children?: ReactNode;
}): ReactNode {
  const ref = useRef<HTMLDialogElement>(null);
  // A close that the caller caused by setting `open` to false is not reported: `onClose` is for the user's closes, so a cancel handler does not also run after a confirmed action.
  const closingForCaller = useRef(false);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) {
      return;
    }
    if (open && !dialog.open) {
      closingForCaller.current = false;
      dialog.showModal();
    } else if (!open && dialog.open) {
      closingForCaller.current = true;
      dialog.close();
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        if (!dismissible) {
          event.preventDefault();
        }
      }}
      onClose={() => {
        // The native close event comes after the close, in a task of its own: one that arrives when the dialog is open again belongs to an earlier close and is not reported.
        if (closingForCaller.current) {
          closingForCaller.current = false;
        } else if (ref.current?.open !== true) {
          onClose();
        }
      }}
      className="m-auto w-full max-w-lg rounded-lg border border-border bg-card p-6 text-card-foreground shadow-lg backdrop:bg-black/40"
    >
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {open ? children : null}
    </dialog>
  );
}

/**
 * A question before something that cannot be taken back: what will happen, a button to do it and one to leave it. While `pending` neither button works and Escape is ignored. The texts are passed in already
 * localized; the caller sets `open` to false in `onCancel` (and after the action is done).
 */
export function ConfirmDialog({
  open,
  title,
  confirmLabel,
  cancelLabel,
  destructive = false,
  pending = false,
  onConfirm,
  onCancel,
  children,
}: {
  readonly open: boolean;
  readonly title: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly destructive?: boolean;
  readonly pending?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly children?: ReactNode;
}): ReactNode {
  return (
    <Dialog open={open} title={title} dismissible={!pending} onClose={onCancel}>
      <div className="flex flex-col gap-4">
        <div className="text-sm text-muted-foreground">{children}</div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={pending} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? "destructive" : "default"} disabled={pending} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** The "more" of a keyset-paged list: shown while the backend has another page, busy while one is loading. The label is passed in already localized. */
export function LoadMore({
  hasMore,
  loading,
  onMore,
  label,
  loadingLabel,
}: {
  readonly hasMore: boolean;
  readonly loading: boolean;
  readonly onMore: () => void;
  readonly label: string;
  readonly loadingLabel: string;
}): ReactNode {
  if (!hasMore) {
    return null;
  }
  return loading ? (
    <Spinner label={loadingLabel} />
  ) : (
    <Button variant="outline" onClick={onMore}>
      {label}
    </Button>
  );
}

/** A checkbox (`<input type="checkbox">`) in the kit's style; it takes the props of `<input>` except `type`. Label it with a `Label` or a `FormField`. */
export function Checkbox({ className, ...props }: Omit<ComponentProps<"input">, "type">): ReactNode {
  // `type` comes last, so a caller cannot make it anything but a checkbox.
  return <input className={cn("size-4 accent-primary", className)} {...props} type="checkbox" />;
}

/** The buttons at the foot of a form in a `Dialog` (`<div>`): they stay at the bottom of the dialog while a long form scrolls above them, across the dialog's whole width, the main action last. */
export function DialogFooter({ className, ...props }: ComponentProps<"div">): ReactNode {
  return (
    <div
      className={cn(
        "sticky bottom-0 -mx-6 -mb-6 flex justify-end gap-2 border-t border-border bg-card px-6 py-3",
        className,
      )}
      {...props}
    />
  );
}

export type LinkProps = ComponentProps<"a"> & VariantProps<typeof buttonVariants>;

/** A link (`<a>`, the props of `<a>`). With a `variant` or a `size` it looks like a `Button` of them (the name of a record in a list row: `variant="ghost" size="sm"`) and is still a link: Enter follows it, it can be opened in a new tab. */
export function Link({ variant, size, className, ...props }: LinkProps): ReactNode {
  const looksLikeButton =
    (variant !== undefined && variant !== null) || (size !== undefined && size !== null);
  return (
    <a
      className={looksLikeButton ? cn(buttonVariants({ variant, size }), className) : className}
      {...props}
    />
  );
}
