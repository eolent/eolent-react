import { Component, useEffect, useRef, useState } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { ApiError } from "@eolent/api-client";
import type { Problem } from "@eolent/api-client";
import { Alert, AlertActions, AlertDescription, AlertTitle, Button } from "@eolent/ui";
import { useT } from "./i18n.tsx";
import { itemDetails } from "./warnings.tsx";

/**
 * The title to show for a problem. The client makes up `Eolent.Unexpected` when a response was not an Eolent error (a proxy's page, a gateway message): its title is not the backend's words. A backend that has no message for the
 * code's title answers with the key itself (`Sources.Refresh.TooSoon.Title`), which is not a text for people either. Both show the shell's generic title.
 */
export function problemTitle(problem: Problem, t: (key: string) => string): string {
  const title = problem.title.trim();
  return problem.code === "Eolent.Unexpected" || title === "" || title === `${problem.code}.Title`
    ? t("shell.error.title")
    : problem.title;
}

/** The detail to show, or undefined: none for a problem the client made up, because its detail can hold internals. */
export function problemDetail(problem: Problem): string | undefined {
  return problem.code === "Eolent.Unexpected" ? undefined : problem.detail;
}

/** Copies a text with the Clipboard API, which exists only in a secure context (on plain HTTP `navigator.clipboard` is undefined although the property is there): `canCopy` is false then, and a copy button is not shown. */
export function useCopy(
  text: string,
  // What starts a new, uncopied state besides a new text: ProblemAlert passes the problem, so a new problem with the same trace id is uncopied too.
  resetKey?: unknown,
): {
  readonly canCopy: boolean;
  readonly copied: boolean;
  readonly copy: () => void;
} {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setCopied(false);
  }, [text, resetKey]);
  const clipboard =
    typeof navigator === "undefined" ? undefined : (navigator as { clipboard?: Clipboard }).clipboard;
  return {
    canCopy: clipboard !== undefined,
    copied,
    copy: () => {
      clipboard?.writeText(text).then(
        () => {
          setCopied(true);
        },
        () => undefined,
      );
    },
  };
}

/**
 * Shows what the backend said went wrong: its title and detail, the messages of refused rules, and the trace id to quote to support. The code is for branching, never for display.
 * A form leaves out the messages of its fields; where there is no form, `allItems` shows them too.
 */
export function ProblemAlert(props: {
  readonly problem: Problem;
  readonly onRetry?: () => void;
  readonly allItems?: boolean;
  /** The fields the form renders: the message of any other field is shown here. */
  readonly shownFields?: readonly string[];
}): ReactNode {
  const t = useT();
  const { problem } = props;
  const detail = problemDetail(problem);
  const ref = useRef<HTMLDivElement>(null);
  const { canCopy, copied, copy } = useCopy(problem.traceId, problem);
  // A failure shows where the user is looking: an alert at the bottom of a long dialog scrolls into view when it appears, unless a refused field has just been given focus (which scrolled to it, the better place). A new problem starts with its own, uncopied reference.
  useEffect(() => {
    if (document.activeElement?.getAttribute("aria-invalid") === "true") {
      return;
    }
    // Typed as optional because a test DOM (jsdom) has no scrollIntoView.
    (ref.current as { scrollIntoView?: (options: ScrollIntoViewOptions) => void } | null)?.scrollIntoView?.({
      block: "nearest",
    });
  }, [problem]);
  return (
    <Alert variant="destructive" ref={ref}>
      <AlertTitle>{problemTitle(problem, t)}</AlertTitle>
      {detail === undefined ? null : <AlertDescription>{detail}</AlertDescription>}
      {itemDetails(problem, props.allItems === true ? "all" : "withoutField", props.shownFields).map(
        (item) => (
          <AlertDescription key={item}>{item}</AlertDescription>
        ),
      )}
      {problem.traceId === "" ? null : (
        <AlertDescription
          action={
            !canCopy ? undefined : (
              <Button variant="ghost" size="xs" onClick={copy}>
                {copied ? t("shell.error.copied") : t("shell.error.copy")}
              </Button>
            )
          }
        >
          <small>{t("shell.error.reference", { traceId: problem.traceId })}</small>
        </AlertDescription>
      )}
      {props.onRetry === undefined ? null : (
        <AlertActions>
          <Button variant="outline" size="sm" onClick={props.onRetry}>
            {t("shell.error.retry")}
          </Button>
        </AlertActions>
      )}
    </Alert>
  );
}

/** An error that is not an ApiError: the page never shows its message (it can hold internals), only that something went wrong. */
function UnexpectedError(props: { readonly onRetry: () => void }): ReactNode {
  const t = useT();
  return (
    <Alert variant="destructive">
      <AlertTitle>{t("shell.error.title")}</AlertTitle>
      <AlertActions>
        <Button variant="outline" size="sm" onClick={props.onRetry}>
          {t("shell.error.retry")}
        </Button>
      </AlertActions>
    </Alert>
  );
}

interface BoundaryProps {
  readonly children?: ReactNode;
  /** When this changes (the page's path), an error being shown is cleared and the children render again. */
  readonly resetKey?: string | undefined;
  /** Called with every error the boundary catches, for logging. */
  readonly onError?: ((error: unknown, info: ErrorInfo) => void) | undefined;
}

interface BoundaryState {
  readonly error: unknown;
  readonly failed: boolean;
  /** The `resetKey` the state belongs to: when the prop differs, the error is cleared before the next render. */
  readonly resetKey: string | undefined;
}

/** Catches errors thrown while rendering below it. An `ApiError` shows as problem details; anything else as a plain failure. "Try again" renders the children again. */
export class ErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { error: undefined, failed: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<BoundaryState> {
    return { error, failed: true };
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
    return props.resetKey === state.resetKey
      ? null
      : { error: undefined, failed: false, resetKey: props.resetKey };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  private readonly retry = (): void => {
    this.setState({ error: undefined, failed: false });
  };

  override render(): ReactNode {
    if (!this.state.failed) {
      return this.props.children;
    }
    return this.state.error instanceof ApiError ? (
      <ProblemAlert problem={this.state.error.problem} onRetry={this.retry} />
    ) : (
      <UnexpectedError onRetry={this.retry} />
    );
  }
}
