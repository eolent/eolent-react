import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button, cn } from "@eolent/ui";
import { useT } from "./i18n.tsx";

export type ToastTone = "success" | "info";

/** A button in a toast that takes back what the message confirms ("Undo"): it runs once and closes the toast. */
export interface ToastAction {
  readonly label: string;
  readonly run: () => void;
}

interface ToastItem {
  readonly id: number;
  readonly message: string;
  readonly tone: ToastTone;
  readonly action?: ToastAction | undefined;
}

export interface Toasts {
  /** Shows a short message that goes away by itself after a few seconds (and has a button to close it); with an action it stays longer, so there is time to use it. */
  readonly notify: (message: string, tone?: ToastTone, action?: ToastAction) => void;
}

/** Nothing happens outside a shell (a page rendered alone, a test): a missing provider is not an error here, because the message only confirms what the page already shows. */
const silent: Toasts = { notify: () => undefined };

const ToastContext = createContext<Toasts>(silent);

/** How long a message stays, in milliseconds. */
export const toastDuration = 5000;

/** How long a message with an action ("Undo") stays: reading it and deciding takes longer than reading a confirmation. */
export const toastActionDuration = 10000;

/** The messages that confirm what the user just did ("Saved"): a live region (`aria-live`, with no `status` role, which a spinner already has) at the bottom of the window, so assistive technology announces them, with at most three at a time. */
export function ToastProvider(props: { readonly children?: ReactNode }): ReactNode {
  const t = useT();
  const [items, setItems] = useState<readonly ToastItem[]>([]);
  const next = useRef(0);
  const notify = useCallback((message: string, tone: ToastTone = "success", action?: ToastAction) => {
    next.current += 1;
    const item: ToastItem = { id: next.current, message, tone, action };
    setItems((previous) => [...previous.slice(-2), item]);
  }, []);
  const dismiss = useCallback((id: number) => {
    setItems((previous) => previous.filter((item) => item.id !== id));
  }, []);
  const value = useMemo(() => ({ notify }), [notify]);
  return (
    <ToastContext.Provider value={value}>
      {props.children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:items-end"
      >
        {items.map((item) => (
          <ToastView key={item.id} item={item} label={t("shell.toast.dismiss")} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView(props: {
  readonly item: ToastItem;
  readonly label: string;
  readonly onDismiss: (id: number) => void;
}): ReactNode {
  const { id } = props.item;
  const { onDismiss } = props;
  useEffect(() => {
    const timer = setTimeout(
      () => {
        onDismiss(id);
      },
      props.item.action === undefined ? toastDuration : toastActionDuration,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [id, onDismiss, props.item.action]);
  return (
    <div
      className={cn(
        "pointer-events-auto flex max-w-sm items-center gap-3 rounded-md border border-border bg-card px-4 py-3 text-sm text-card-foreground shadow-lg",
        props.item.tone === "success" && "border-l-4 border-l-primary",
      )}
    >
      <span>{props.item.message}</span>
      {props.item.action === undefined ? null : (
        <Button
          variant="outline"
          size="sm"
          className="h-6 px-2 text-xs"
          onClick={() => {
            props.item.action?.run();
            onDismiss(id);
          }}
        >
          {props.item.action.label}
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="h-6 px-2 text-xs"
        onClick={() => {
          onDismiss(id);
        }}
      >
        {props.label}
      </Button>
    </div>
  );
}

/** The toasts of the shell: `notify("Saved")`. Outside a shell it does nothing. */
export function useToast(): Toasts {
  return useContext(ToastContext);
}
