import { ConfirmDialog } from "@eolent/ui";
import { useState } from "react";
import type { ReactNode } from "react";

/** What a confirmation says: the texts are passed in already localized, the kit has no strings of its own. */
export interface Question {
  readonly title: string;
  /** What will happen, and what can still be undone. */
  readonly detail: ReactNode;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  /** The confirm button is red when the action cannot be taken back; a reversible one (a deactivation) keeps the plain style. */
  readonly destructive?: boolean;
}

/**
 * A question before an action that deletes, removes or deactivates a record (ADR-0010-R2). `ask(question, action)` opens the dialog and runs `action` only when the user confirms;
 * the returned node is the dialog and goes anywhere in the page's markup.
 */
export function useAsk(): readonly [(question: Question, action: () => void) => void, ReactNode] {
  const [asking, setAsking] = useState<
    { readonly question: Question; readonly action: () => void } | undefined
  >(undefined);
  const dialog = (
    <ConfirmDialog
      open={asking !== undefined}
      title={asking?.question.title ?? ""}
      confirmLabel={asking?.question.confirmLabel ?? ""}
      cancelLabel={asking?.question.cancelLabel ?? ""}
      destructive={asking?.question.destructive ?? false}
      onConfirm={() => {
        const action = asking?.action;
        setAsking(undefined);
        action?.();
      }}
      onCancel={() => {
        setAsking(undefined);
      }}
    >
      {asking?.question.detail}
    </ConfirmDialog>
  );
  return [
    (question, action) => {
      setAsking({ question, action });
    },
    dialog,
  ];
}
