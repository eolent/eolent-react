import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Alert, AlertActions, AlertDescription, Button } from "@eolent/ui";
import { useT } from "./i18n.tsx";

/** What `Shell` takes to tell a person that a new version of the application was deployed (hub plan `new-version-prompt`). */
export interface VersionCheck {
  /** The build id of the code that runs now (the template bakes it in as `__EOLENT_BUILD_ID__`). */
  readonly current: string;
  /** The file the build writes with the deployed id, `{ "version": "<id>" }`; same origin only, `/version.json` unless given. */
  readonly url?: string | undefined;
  /** How often the file is read while the tab is visible, in seconds; 600 unless given. */
  readonly intervalSeconds?: number | undefined;
  /** What Reload does, `window.location.reload()` unless given (a test; an application that must clean up first). The browser's own leave question for unsaved input (`useUnsavedChanges`) is asked by the reload itself. */
  readonly reload?: (() => void) | undefined;
}

const defaultInterval = 600;

/** Whether `url` is a path or an address of this page's own origin: the check never sends a request anywhere else. */
function sameOrigin(url: string): boolean {
  try {
    return new URL(url, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

/** The deployed build id, or undefined when the file cannot be read (missing, not JSON, another shape, offline): a failed check is never an error. */
async function readDeployed(url: string): Promise<string | undefined> {
  try {
    const address = new URL(url, window.location.href);
    address.searchParams.set("t", String(Date.now()));
    const response = await fetch(address.toString(), { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) {
      return undefined;
    }
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "version" in body &&
      typeof body.version === "string" &&
      body.version !== ""
    ) {
      return body.version;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether a new version is available: the deployed id differs from `check.current` (read when the tab becomes visible and on a timer while it is visible), or a lazy file of this build failed to load (Vite's
 * `vite:preloadError`: the files of the old build are gone). `dismiss` hides the notice for what it announced; the next version brings it back.
 */
export function useNewVersion(check: VersionCheck | undefined): {
  readonly available: boolean;
  readonly dismiss: () => void;
} {
  const current = check?.current;
  const url = check?.url ?? "/version.json";
  const interval = (check?.intervalSeconds ?? defaultInterval) * 1000;
  // What the notice announces: the deployed id, or "chunk" for a failed file. A dismissed one stays hidden until another is announced.
  const [announced, setAnnounced] = useState<string | undefined>(undefined);
  const [dismissed, setDismissed] = useState<string | undefined>(undefined);
  const running = useRef(false);
  const enabled = current !== undefined;
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const onPreloadError = (event: Event): void => {
      // Vite would rethrow the error; the notice is the answer.
      event.preventDefault();
      setAnnounced("chunk");
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => {
      window.removeEventListener("vite:preloadError", onPreloadError);
    };
  }, [enabled]);
  useEffect(() => {
    if (current === undefined || !sameOrigin(url)) {
      return undefined;
    }
    let stopped = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const check_ = async (): Promise<void> => {
      if (running.current) {
        return;
      }
      running.current = true;
      const deployed = await readDeployed(url);
      running.current = false;
      if (!stopped && deployed !== undefined && deployed !== current) {
        setAnnounced(deployed);
      }
    };
    const start = (): void => {
      timer ??= setInterval(() => {
        void check_();
      }, interval);
    };
    const stop = (): void => {
      if (timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
      }
    };
    const onVisibility = (): void => {
      if (document.visibilityState === "visible") {
        void check_();
        start();
      } else {
        stop();
      }
    };
    if (document.visibilityState === "visible") {
      start();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [current, url, interval]);
  const dismiss = useCallback(() => {
    setDismissed(announced);
  }, [announced]);
  return { available: announced !== undefined && announced !== dismissed, dismiss };
}

/** The notice of a new version: not a modal, never a reload by itself; Reload asks the browser to reload, which asks first when a form holds unsaved input. */
export function NewVersionNotice(props: {
  readonly onReload: () => void;
  readonly onDismiss: () => void;
}): ReactNode {
  const t = useT();
  return (
    <Alert>
      <AlertDescription>{t("shell.version.available")}</AlertDescription>
      <AlertActions>
        <Button size="sm" onClick={props.onReload}>
          {t("shell.version.reload")}
        </Button>
        <Button size="sm" variant="ghost" onClick={props.onDismiss}>
          {t("shell.version.dismiss")}
        </Button>
      </AlertActions>
    </Alert>
  );
}
