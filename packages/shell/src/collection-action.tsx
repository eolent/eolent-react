import { usePermission } from "@eolent/core/react";
import { Button } from "@eolent/ui";
import { useRef } from "react";
import type { ReactNode } from "react";
import { useAsk } from "./ask.tsx";
import { newIdempotencyKey, useChange } from "./data.tsx";
import { useT } from "./i18n.tsx";
import { ProblemAlert } from "./problem.tsx";
import type { RecordAsk } from "./record-section.tsx";

/** The props of `CollectionAction`: a button in the `actions` of a list page that runs an action on the whole collection (`POST /api/v1/<plural>/actions/<verb>`). */
export interface CollectionActionProps {
  /** The button's text, already localized. */
  readonly label: string;
  /**
   * The call. It runs through `useChange`, so one runs at a time and a second press sends nothing. The idempotency key belongs to this button: the same for a retry after a failure, a new one after a
   * success (the next press is a new intention).
   */
  readonly run: (idempotencyKey: string) => Promise<unknown>;
  /** Called after a success, once the toast is shown: pass the `reload` of the page controls, so the list shows what the action changed. */
  readonly onDone: () => void;
  /** The permission the action needs; without it the button is not shown. Left out, the button is shown to whoever sees the list. */
  readonly permission?: string;
  /** A question before the action (a sync that costs something may ask); the cancel text is the shell's. */
  readonly ask?: RecordAsk;
  /** The toast after a success (already localized); `null` shows none; the shell's _Saved_ when left out. A refusal is a toast, or, where the page has no toast provider, an alert beside the button. */
  readonly success?: string | null;
  /** What to do with the answer after a success (show the counts a sync returned), before `onDone`. */
  readonly then?: (result: unknown) => void;
}

/**
 * The button of an action on a whole collection, for the `actions` of a list page (decision 3 of the collection actions plan; the counterpart of a `RecordAction`). It calls the action, shows a refusal as a
 * toast and, when the call succeeds, shows the success toast and loads the list again (`onDone`).
 */
export function CollectionAction(props: CollectionActionProps): ReactNode {
  return props.permission === undefined ? (
    <ActionButton {...props} />
  ) : (
    <Guarded permission={props.permission}>
      <ActionButton {...props} />
    </Guarded>
  );
}

function Guarded(props: { readonly permission: string; readonly children: ReactNode }): ReactNode {
  return usePermission(props.permission) ? props.children : null;
}

// The hooks live here so that a button the person may not see sends nothing and keeps no key.
function ActionButton(props: CollectionActionProps): ReactNode {
  const { label, run, onDone, ask, success, then } = props;
  const t = useT();
  const change = useChange();
  const [question, dialog] = useAsk();
  // One idempotency key per button, until the action succeeds.
  const key = useRef<string | undefined>(undefined);
  const go = (): void => {
    const current = key.current ?? newIdempotencyKey();
    key.current = current;
    const call = async (): Promise<unknown> => {
      const value = await run(current);
      key.current = undefined;
      return value;
    };
    // The record of a success may be `undefined` (a 204): `run` resolves with `{ value }` so that a failure, which is undefined, is told from it.
    void change
      .run(async () => ({ value: await call() }), {
        failure: "toast",
        ...(success === undefined ? {} : { success }),
      })
      .then((done) => {
        if (done === undefined) {
          return;
        }
        // The list is loaded again even when the caller's `then` throws.
        try {
          then?.(done.value);
        } finally {
          onDone();
        }
      });
  };
  return (
    <>
      <Button
        variant="outline"
        disabled={change.pending}
        onClick={() => {
          if (ask === undefined) {
            go();
          } else {
            question({ ...ask, cancelLabel: t("shell.record.cancel") }, go);
          }
        }}
      >
        {label}
      </Button>
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} allItems />}
      {dialog}
    </>
  );
}
