import { cloneElement, isValidElement, useId } from "react";
import type { ReactElement, ReactNode } from "react";

/**
 * An action with a sentence that says what it does, so that two buttons side by side are not mistaken for each other. The sentence also describes the action for assistive technology: `children` is the one button (or link), which gets
 * `aria-describedby` pointing to the sentence.
 */
export function ActionRow(props: { readonly help: string; readonly children: ReactNode }): ReactNode {
  const helpId = useId();
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <p id={helpId} className="text-sm text-muted-foreground">
        {props.help}
      </p>
      <div className="shrink-0">
        {isValidElement(props.children)
          ? cloneElement(props.children as ReactElement<{ "aria-describedby"?: string }>, {
              "aria-describedby": helpId,
            })
          : props.children}
      </div>
    </div>
  );
}
