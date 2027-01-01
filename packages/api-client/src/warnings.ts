// Warnings that a person may confirm (hub spec/warnings.md). The client asks the person and sends the same request again,
// so a form, a delete and an action need nothing of their own.

/** One warning of a refusal: an item with a key. */
export interface Warning {
  readonly code: string;
  /** The localized message of the item, when the backend has one. */
  readonly detail?: string;
  /** The JSON Pointer of the value the warning is about, when it has one. */
  readonly pointer?: string;
  /** The key that confirms it. */
  readonly confirm: string;
}

/**
 * Asks the person about the warnings of one request: `true` sends it again with their keys, `false` leaves it refused. It must ask a person: an application does not confirm on its own (spec/warnings.md section 5).
 */
export type WarningHandler = (warnings: readonly Warning[]) => Promise<boolean>;

let handlers: readonly { readonly handler: WarningHandler }[] = [];

/**
 * Makes `handler` the one that asks about warnings, for every client that has no `confirmWarnings` of its own; the returned function takes it back. The shell (`@eolent/shell`) does this, so an application
 * with a shell needs nothing. With no handler a warning is an ordinary refusal.
 */
export function setWarningHandler(handler: WarningHandler): () => void {
  const entry = { handler };
  handlers = [...handlers, entry];
  return () => {
    handlers = handlers.filter((other) => other !== entry);
  };
}

/** The handler set last, if any. */
export function currentWarningHandler(): WarningHandler | undefined {
  return handlers.at(-1)?.handler;
}

/** The warnings of a refusal that can be confirmed: undefined unless it is a validation refusal in which every item has a key. */
export function confirmableWarnings(problem: {
  readonly status: number;
  readonly code: string;
  readonly errors?: readonly unknown[] | null;
}): readonly Warning[] | undefined {
  const items = problem.errors ?? [];
  return problem.status === 400 &&
    problem.code === "Eolent.Validation" &&
    items.length > 0 &&
    items.every((item) => typeof (item as { confirm?: unknown }).confirm === "string")
    ? (items as readonly Warning[])
    : undefined;
}
