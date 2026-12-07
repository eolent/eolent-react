import { Component, useEffect, useRef, useState } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { ApiError } from "@eolent/api-client";
import type { Problem } from "@eolent/api-client";
import { Alert, AlertActions, AlertDescription, AlertTitle, Button } from "@eolent/ui";
import { useT } from "./i18n.tsx";

/** Shows what the backend said went wrong: its title and detail, and the trace id to quote to support. The code is for branching, never for display. */
export function ProblemAlert(props: { readonly problem: Problem; readonly onRetry?: () => void }): ReactNode {
  const t = useT();
  const { problem } = props;
  // The client makes up this problem when a response was not an Eolent error (a proxy's page, a gateway message): its title and detail are not the backend's words and its detail can hold internals, so the page shows only that something went wrong.
  const synthetic = problem.code === "Eolent.Unexpected";
  const ref = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  // A failure shows where the user is looking: an alert at the bottom of a long dialog scrolls into view when it appears, unless a refused field has just been given focus (which scrolled to it, the better place). A new problem starts with its own, uncopied reference.
  useEffect(() => {
    setCopied(false);
    if (document.activeElement?.getAttribute("aria-invalid") === "true") {
      return;
    }
    // Typed as optional because a test DOM (jsdom) has no scrollIntoView.
    (ref.current as { scrollIntoView?: (options: ScrollIntoViewOptions) => void } | null)?.scrollIntoView?.({
      block: "nearest",
    });
  }, [problem]);
  // The Clipboard API exists only in a secure context: on plain HTTP `navigator.clipboard` is undefined although the property is there, so the button is shown only when the API is.
  const clipboard =
    typeof navigator === "undefined" ? undefined : (navigator as { clipboard?: Clipboard }).clipboard;
  function copy(): void {
    clipboard?.writeText(problem.traceId).then(
      () => {
        setCopied(true);
      },
      () => undefined,
    );
  }
  return (
    <Alert variant="destructive" ref={ref}>
      <AlertTitle>{synthetic ? t("shell.error.title") : problem.title}</AlertTitle>
      {synthetic || problem.detail === undefined ? null : (
        <AlertDescription>{problem.detail}</AlertDescription>
      )}
      {problem.traceId === "" ? null : (
        <AlertDescription
          action={
            clipboard === undefined ? undefined : (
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
