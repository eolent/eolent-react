import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import type { Problem } from "@eolent/api-client";
import { Button, Toast, ToastRegion } from "@eolent/ui";
import { useT } from "./i18n.tsx";
import { problemDetail, problemTitle, useCopy } from "./problem.tsx";
import { itemDetails } from "./warnings.tsx";

export type ToastTone = "success" | "info" | "error";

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
  /** For a refusal: what the backend said, drawn as `ProblemAlert` draws it. */
  readonly problem?: Problem | undefined;
}

/** The tone of a `notify` message: an error is shown only through `problem`, so it is drawn and kept as a refusal. */
export type NoticeTone = Exclude<ToastTone, "error">;

export interface Toasts {
  /** Shows a short message that goes away by itself after a few seconds (and has a button to close it); with an action it stays longer, so there is time to use it. */
  readonly notify: (message: string, tone?: NoticeTone, action?: ToastAction) => void;
  /**
   * Shows a refusal of something the user asked for (a page action answered with a 409, a 429, a code host that does not answer): the problem's title (the shell's generic one for a made-up problem or a title that is its own
   * key), its detail and its trace id with a copy button. It stays until the user closes it, is announced at once (`role="alert"`), and outlasts every older success or info toast (an older one makes room first; only when nothing but refusals is open does the oldest refusal go, because the newest toast is always shown).
   */
  readonly problem: (problem: Problem) => void;
}

/** Nothing happens outside a shell (a page rendered alone, a test): a missing provider is not an error here, because the message only confirms what the page already shows. */
const silent: Toasts = { notify: () => undefined, problem: () => undefined };

/** How many toasts are shown at once. */
const toastLimit = 3;

/**
 * Adds a toast and makes room when there are too many. The new toast is always shown (a confirmation or an Undo is never lost). Of the older ones, the oldest success or info toast goes first; when only refusals are left, the
 * oldest refusal goes, so a burst of failures cannot fill the window.
 */
function addToast(items: readonly ToastItem[], item: ToastItem): readonly ToastItem[] {
  const older = [...items];
  while (older.length >= toastLimit) {
    const passing = older.findIndex((entry) => entry.tone !== "error");
    older.splice(passing < 0 ? 0 : passing, 1);
  }
  return [...older, item];
}

const ToastContext = createContext<Toasts>(silent);

// True under a ToastProvider: useChange sends a refusal to a toast only when one can show it, and keeps it in its own problem otherwise.
const ToastPresence = createContext(false);

/** True when a `ToastProvider` is mounted above, so a toast will be seen (internal to the shell). */
export function useToastsShown(): boolean {
  return use(ToastPresence);
}

/** How long a message stays, in milliseconds. */
export const toastDuration = 5000;

/** How long a message with an action ("Undo") stays: reading it and deciding takes longer than reading a confirmation. */
export const toastActionDuration = 10000;

/** The messages that confirm what the user just did ("Saved"): a live region (`aria-live`, with no `status` role, which a spinner already has) at the bottom of the window, so assistive technology announces them, with at most three at a time. */
export function ToastProvider(props: { readonly children?: ReactNode }): ReactNode {
  const t = useT();
  const [items, setItems] = useState<readonly ToastItem[]>([]);
  const next = useRef(0);
  const notify = useCallback((message: string, tone: NoticeTone = "success", action?: ToastAction) => {
    next.current += 1;
    const item: ToastItem = { id: next.current, message, tone, action };
    setItems((previous) => addToast(previous, item));
  }, []);
  const problem = useCallback((refusal: Problem) => {
    next.current += 1;
    // A refusal is drawn from its problem (with the title guard), never from the message.
    const item: ToastItem = { id: next.current, message: "", tone: "error", problem: refusal };
    setItems((previous) => addToast(previous, item));
  }, []);
  const dismiss = useCallback((id: number) => {
    setItems((previous) => previous.filter((item) => item.id !== id));
  }, []);
  const value = useMemo(() => ({ notify, problem }), [notify, problem]);
  return (
    <ToastContext value={value}>
      <ToastPresence value={true}>{props.children}</ToastPresence>
      <ToastRegion aria-live="polite">
        {items.map((item) => (
          <ToastView key={item.id} item={item} label={t("shell.toast.dismiss")} onDismiss={dismiss} />
        ))}
      </ToastRegion>
    </ToastContext>
  );
}

function ToastView(props: {
  readonly item: ToastItem;
  readonly label: string;
  readonly onDismiss: (id: number) => void;
}): ReactNode {
  const { id, problem } = props.item;
  const { onDismiss } = props;
  useEffect(() => {
    // A refusal stays until the user closes it: it may not be read in a few seconds, and nothing else on the page keeps it.
    if (problem !== undefined) {
      return undefined;
    }
    const timer = setTimeout(
      () => {
        onDismiss(id);
      },
      props.item.action === undefined ? toastDuration : toastActionDuration,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [id, onDismiss, props.item.action, problem]);
  if (problem !== undefined) {
    return (
      <Toast tone="error" role="alert">
        <ProblemText problem={problem} />
        <Button
          variant="ghost"
          size="xs"
          onClick={() => {
            onDismiss(id);
          }}
        >
          {props.label}
        </Button>
      </Toast>
    );
  }
  return (
    <Toast tone={props.item.tone}>
      <span>{props.item.message}</span>
      {props.item.action === undefined ? null : (
        <Button
          variant="outline"
          size="xs"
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
        size="xs"
        onClick={() => {
          onDismiss(id);
        }}
      >
        {props.label}
      </Button>
    </Toast>
  );
}

/** The words of a refusal in a toast: the title, the detail, and the trace id with a copy button where the Clipboard API exists. */
function ProblemText(props: { readonly problem: Problem }): ReactNode {
  const t = useT();
  const { problem } = props;
  const detail = problemDetail(problem);
  const { canCopy, copied, copy } = useCopy(problem.traceId);
  return (
    <span>
      <strong>{problemTitle(problem, t)}</strong>
      {detail === undefined ? null : (
        <>
          <br />
          {detail}
        </>
      )}
      {itemDetails(problem, "all").map((item) => (
        <Fragment key={item}>
          <br />
          {item}
        </Fragment>
      ))}
      {problem.traceId === "" ? null : (
        <>
          <br />
          <small>{t("shell.error.reference", { traceId: problem.traceId })}</small>{" "}
          {canCopy ? (
            <Button variant="ghost" size="xs" onClick={copy}>
              {copied ? t("shell.error.copied") : t("shell.error.copy")}
            </Button>
          ) : null}
        </>
      )}
    </span>
  );
}

/** The toasts of the shell: `notify("Saved")`, `problem(refusal)`. Outside a shell it does nothing. */
export function useToast(): Toasts {
  return use(ToastContext);
}
