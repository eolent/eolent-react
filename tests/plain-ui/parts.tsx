// The controls and content parts of the plain kit: the browser's own elements with a class of the kit each, styled by styles.css. Behaviour (roles, names, keyboard, focus) is the contract's.
import { createContext, use, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { cn, shows, space } from "./base.ts";
import type {
  AlertDescriptionProps,
  AlertProps,
  BadgeProps,
  ButtonProps,
  ChoiceProps,
  FieldsetProps,
  InputProps,
  LinkProps,
  PropsOf,
  SelectProps,
  TableCellProps,
  TableHeadProps,
  TextareaProps,
  Ui,
} from "./types.ts";

export const buttonVariants: Ui["buttonVariants"] = (props) =>
  cn(
    "plain-button",
    `plain-button-${props?.variant ?? "default"}`,
    `plain-size-${props?.size ?? "default"}`,
    props?.class,
    props?.className,
  );

export const badgeVariants: Ui["badgeVariants"] = (props) =>
  cn("plain-badge", `plain-badge-${props?.variant ?? "default"}`, props?.class, props?.className);

export const alertVariants: Ui["alertVariants"] = (props) =>
  cn("plain-alert", `plain-alert-${props?.variant ?? "default"}`, props?.class, props?.className);

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps): ReactNode {
  return <button type={type} className={buttonVariants({ variant, size, className })} {...props} />;
}

export function Link({ variant, size, inline, className, ...props }: LinkProps): ReactNode {
  const looksLikeButton =
    (variant !== undefined && variant !== null) || (size !== undefined && size !== null);
  return (
    <a
      className={
        looksLikeButton
          ? buttonVariants({ variant, size, className })
          : cn("plain-link", inline === true && "plain-link-inline", className)
      }
      {...props}
    />
  );
}

export function Input({ numeric = false, maxWidth, className, ...props }: InputProps): ReactNode {
  return (
    <input
      className={cn("plain-control", numeric && "plain-numeric", className)}
      data-width={maxWidth}
      {...props}
    />
  );
}

export function Select({ maxWidth, className, ...props }: SelectProps): ReactNode {
  return <select className={cn("plain-control", className)} data-width={maxWidth} {...props} />;
}

export function Textarea({ mono, className, ...props }: TextareaProps): ReactNode {
  return (
    <textarea
      className={cn("plain-control", mono === true && "plain-mono plain-small", className)}
      {...props}
    />
  );
}

export function Label({ className, ...props }: PropsOf<"Label">): ReactNode {
  return <label className={cn("plain-label", className)} {...props} />;
}

export function Checkbox({ className, ...props }: PropsOf<"Checkbox">): ReactNode {
  return <input className={className} {...props} type="checkbox" />;
}

export function Choice({ label, detail, level = 0, ...props }: ChoiceProps): ReactNode {
  const indent = level === 0 ? undefined : { paddingInlineStart: `${String(level * 2)}em` };
  const choice = (
    <label className="plain-choice" style={detail === undefined ? indent : undefined}>
      <input {...props} type="checkbox" />
      <span>{label}</span>
    </label>
  );
  return detail === undefined ? (
    choice
  ) : (
    <div className="plain-choice" style={indent}>
      {choice}
      {detail}
    </div>
  );
}

export function Fieldset({ legend, className, children, ...props }: FieldsetProps): ReactNode {
  return (
    <fieldset className={cn("plain-fieldset", className)} {...props}>
      <legend>{legend}</legend>
      {children}
    </fieldset>
  );
}

const HiddenFieldLabels = createContext(false);

export function FieldLabelsHidden({ children }: PropsOf<"FieldLabelsHidden">): ReactNode {
  return <HiddenFieldLabels.Provider value>{children}</HiddenFieldLabels.Provider>;
}

export function FormField({
  htmlFor,
  label,
  help,
  error,
  required,
  wide,
  className,
  children,
}: PropsOf<"FormField">): ReactNode {
  const hidden = use(HiddenFieldLabels);
  return (
    <div className={cn("plain-field", wide === true && "plain-wide", className)}>
      <label
        id={`${htmlFor}-label`}
        htmlFor={htmlFor}
        className={hidden ? "plain-hidden" : cn("plain-label", required === true && "plain-required")}
      >
        {label}
      </label>
      {children}
      {help === undefined ? null : (
        <p id={`${htmlFor}-help`} className="plain-muted plain-small">
          {help}
        </p>
      )}
      {error === undefined ? null : (
        <p id={`${htmlFor}-error`} role="alert" className="plain-error plain-small">
          {error}
        </p>
      )}
    </div>
  );
}

export function Card({ className, ...props }: PropsOf<"Card">): ReactNode {
  return <div className={cn("plain-box", className)} {...props} />;
}

export function CardHeader({ className, ...props }: PropsOf<"CardHeader">): ReactNode {
  return <div className={cn("plain-box-head", className)} {...props} />;
}

export function CardTitle({ as: Heading = "h3", className, ...props }: PropsOf<"CardTitle">): ReactNode {
  return <Heading className={cn("plain-title", className)} {...props} />;
}

export function CardContent({ className, ...props }: PropsOf<"CardContent">): ReactNode {
  return <div className={cn("plain-box-body", className)} {...props} />;
}

export function Badge({ variant, className, ...props }: BadgeProps): ReactNode {
  return <span className={badgeVariants({ variant, className })} {...props} />;
}

export function Alert({ variant, role, className, ...props }: AlertProps): ReactNode {
  return (
    <div
      role={role ?? (variant === "destructive" ? "alert" : "status")}
      className={alertVariants({ variant, className })}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }: PropsOf<"AlertTitle">): ReactNode {
  return <h5 className={cn("plain-alert-title", className)} {...props} />;
}

export function AlertDescription({
  action,
  actionGap = "sm",
  className,
  children,
  ...props
}: AlertDescriptionProps): ReactNode {
  return (
    <div className={className} {...props}>
      {children}
      {shows(action) ? <span style={{ marginInlineStart: space(actionGap) }}>{action}</span> : null}
    </div>
  );
}

export function AlertActions({ className, ...props }: PropsOf<"AlertActions">): ReactNode {
  return <div className={cn("plain-alert-actions", className)} {...props} />;
}

export function Skeleton({ className, ...props }: PropsOf<"Skeleton">): ReactNode {
  return <div aria-hidden="true" className={cn("plain-skeleton", className)} {...props} />;
}

/** The plain spinner shows its label as text: the label is what it says, to everyone. */
export function Spinner({ label, className, ...props }: PropsOf<"Spinner">): ReactNode {
  return (
    <span role="status" className={cn("plain-spinner", className)} {...props}>
      {label}
    </span>
  );
}

export function EmptyState({ action, className, children }: PropsOf<"EmptyState">): ReactNode {
  return (
    <div className={cn("plain-empty", className)}>
      <p>{children}</p>
      {action}
    </div>
  );
}

export function Table({ className, ...props }: PropsOf<"Table">): ReactNode {
  return (
    <div className="plain-table-frame">
      <table className={cn("plain-table", className)} {...props} />
    </div>
  );
}

export function TableHeader(props: PropsOf<"TableHeader">): ReactNode {
  return <thead {...props} />;
}

export function TableBody(props: PropsOf<"TableBody">): ReactNode {
  return <tbody {...props} />;
}

export function TableRow(props: PropsOf<"TableRow">): ReactNode {
  return <tr {...props} />;
}

export function TableHead({ numeric, className, ...props }: TableHeadProps): ReactNode {
  return <th className={cn(numeric === true && "plain-numeric", className)} {...props} />;
}

export function TableCell({
  actions,
  valign,
  numeric,
  nowrap,
  className,
  ...props
}: TableCellProps): ReactNode {
  return (
    <td
      className={cn(
        actions === true && "plain-row-actions",
        valign === "top" && "plain-top",
        numeric === true && "plain-numeric",
        nowrap === true && "plain-nowrap",
        className,
      )}
      {...props}
    />
  );
}

export function Tabs({ tabs, value, onValueChange, label, children }: PropsOf<"Tabs">): ReactNode {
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
    <div className="plain-tabs">
      <div role="tablist" aria-label={label}>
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
      <div role="tabpanel" id={`${prefix}-panel`} aria-labelledby={`${prefix}-tab-${value}`}>
        {children}
      </div>
    </div>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  dismissible = true,
  wide = false,
  children,
}: PropsOf<"Dialog">): ReactNode {
  const ref = useRef<HTMLDialogElement>(null);
  // A close the caller causes (open set to false) is not reported: onClose is for the user's closes only.
  // The contract's Dialog test covers both cases: the user's close (Escape) is reported, a close the caller causes (open set to false) is not. The browser fires `close` after the
  // dialog has closed, in a task of its own, so the flag set before `dialog.close()` is still set when that event arrives.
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
      className={cn("plain-dialog", wide && "plain-dialog-wide")}
      onCancel={(event) => {
        if (!dismissible) {
          event.preventDefault();
        }
      }}
      onClose={() => {
        // The close event comes in a task of its own; one that arrives while the dialog is open again belongs to an earlier close.
        if (closingForCaller.current) {
          closingForCaller.current = false;
        } else if (ref.current?.open !== true) {
          onClose();
        }
      }}
    >
      <h2 className="plain-title">{title}</h2>
      {open ? children : null}
    </dialog>
  );
}

export function DialogFooter({ className, ...props }: PropsOf<"DialogFooter">): ReactNode {
  return <div className={cn("plain-dialog-footer", className)} {...props} />;
}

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
}: PropsOf<"ConfirmDialog">): ReactNode {
  return (
    <Dialog open={open} title={title} dismissible={!pending} onClose={onCancel}>
      <div>{children}</div>
      <DialogFooter>
        <Button variant="outline" disabled={pending} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={destructive ? "destructive" : "default"} disabled={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

export function LoadMore({ hasMore, loading, onMore, label, loadingLabel }: PropsOf<"LoadMore">): ReactNode {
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

export function CodeBlock({
  id,
  label,
  title,
  value,
  labels,
  onChange,
  previewLines = 12,
}: PropsOf<"CodeBlock">): ReactNode {
  const [expanded, setExpanded] = useState(false);
  const [copiedValue, setCopiedValue] = useState<string | undefined>(undefined);
  const lines = value.split("\n").length;
  const canCopy =
    typeof navigator !== "undefined" &&
    (navigator as { readonly clipboard?: unknown }).clipboard !== undefined;
  const copy = (): void => {
    const text = value;
    navigator.clipboard.writeText(text).then(
      () => {
        setCopiedValue(text);
      },
      () => {
        setCopiedValue(undefined);
      },
    );
  };
  return (
    <div className="plain-code-block">
      <FormField htmlFor={id} label={label}>
        <Textarea id={id} mono readOnly rows={Math.min(previewLines, Math.max(3, lines))} value={value} />
      </FormField>
      <div className="plain-code-block-actions">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setExpanded(true);
          }}
        >
          {labels.expand}
        </Button>
        {canCopy ? (
          <Button variant="ghost" size="sm" onClick={copy}>
            {copiedValue === value ? labels.copied : labels.copy}
          </Button>
        ) : null}
      </div>
      <Dialog
        open={expanded}
        wide
        title={title}
        onClose={() => {
          setExpanded(false);
        }}
      >
        <Textarea
          aria-label={label}
          mono
          readOnly={onChange === undefined}
          rows={Math.min(40, Math.max(20, lines + 1))}
          value={value}
          onChange={(event) => {
            onChange?.(event.target.value);
          }}
        />
        <DialogFooter>
          <Button
            onClick={() => {
              setExpanded(false);
            }}
          >
            {labels.done}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
