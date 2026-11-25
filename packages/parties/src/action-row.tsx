import type { ReactNode } from "react";

/** An action with a sentence that says what it does, so that two buttons side by side are not mistaken for each other. */
export function ActionRow(props: { readonly help: string; readonly children: ReactNode }): ReactNode {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <p className="text-sm text-muted-foreground">{props.help}</p>
      <div className="shrink-0">{props.children}</div>
    </div>
  );
}
