import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ApiError, createClient } from "@eolent/api-client";
import type { Problem } from "@eolent/api-client";
import { createStaticAuthSession, loadAccess } from "@eolent/core";
import type { Access, AuthSession } from "@eolent/core";
import { createProxySession } from "@eolent/core/proxy";
import { AccessProvider, AuthProvider } from "@eolent/core/react";
import {
  I18nProvider,
  ProblemAlert,
  Shell,
  createTranslator,
  loadTranslator,
  shellMessages,
} from "@eolent/shell";
import type { Translator } from "@eolent/shell";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Label,
  Spinner,
  applyTheme,
} from "@eolent/ui";
import type { ThemeMode } from "@eolent/ui";
import { createSampleRegistry, sampleMessages, sampleMessagesCs, setClient } from "./modules.tsx";

const registry = createSampleRegistry();

// Behind a same-origin proxy that signs people in and adds the bearer token (`VITE_EOLENT_AUTH=proxy`), the sample has no sign-in page of its own: the proxy's login page and logout page do it, and a 401 sends the browser back
// to the login page. The end-to-end tests run it so behind e2e/test-proxy.ts.
const proxyMode = import.meta.env.VITE_EOLENT_AUTH === "proxy";
const proxyLoginUrl = (import.meta.env.VITE_EOLENT_LOGIN_URL as string | undefined) ?? "/login";
const proxyLogoutUrl = (import.meta.env.VITE_EOLENT_LOGOUT_URL as string | undefined) ?? "/logout";

function usePath(): [string, (path: string) => void] {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = (): void => {
      setPath(window.location.pathname);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
    };
  }, []);
  const navigate = useCallback((next: string) => {
    window.history.pushState(null, "", next);
    setPath(next);
  }, []);
  return [path, navigate];
}

/** What the token says about its subject, for the header; the backend, not this page, decides what the token may do. */
function subjectOf(token: string): string {
  try {
    const payload = token.split(".")[1] ?? "";
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { sub?: string };
    return claims.sub ?? "unknown";
  } catch {
    return "unknown";
  }
}

function problemOf(error: unknown): Problem {
  return error instanceof ApiError
    ? error.problem
    : {
        type: "urn:eolent:error:Eolent.Unexpected",
        title: "",
        status: 0,
        code: "Eolent.Unexpected",
        traceId: "",
      };
}

/** The sign-in page behind a proxy: the proxy's login page signs in, so this page only sends the browser there (after a refusal right after a sign-in, when the session did not do it itself). */
function ProxySignIn(props: {
  readonly onSignIn: () => void;
  readonly problem: Problem | undefined;
}): ReactNode {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 p-8">
      <Card>
        <CardHeader>
          <CardTitle>Eolent sample</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            The proxy in front of this application signs you in.
          </p>
          <Button onClick={props.onSignIn}>Sign in</Button>
          {props.problem === undefined ? null : <ProblemAlert problem={props.problem} />}
        </CardContent>
      </Card>
    </div>
  );
}

function SignIn(props: {
  readonly onToken: (token: string) => void;
  readonly problem: Problem | undefined;
}): ReactNode {
  const [dev, setDev] = useState<Record<string, string>>({});
  const [pasted, setPasted] = useState("");
  useEffect(() => {
    if (!import.meta.env.DEV) {
      return;
    }
    const controller = new AbortController();
    fetch("/dev/tokens", { signal: controller.signal })
      .then((response) => response.json() as Promise<Record<string, string>>)
      .then(setDev, () => undefined);
    return () => {
      controller.abort();
    };
  }, []);
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 p-8">
      <Card>
        <CardHeader>
          <CardTitle>Eolent sample</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            Sign in with a test token of the sample backend. The backend prints no password: it issues tokens
            for its fixture tenants at every start.
          </p>
          {Object.keys(dev).length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {Object.entries(dev).map(([name, token]) => (
                <Button
                  key={name}
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    props.onToken(token);
                  }}
                >
                  {name.toLowerCase().replace(/_/g, " ")}
                </Button>
              ))}
            </div>
          ) : null}
          <Label htmlFor="token">Or paste a token</Label>
          <textarea
            id="token"
            className="h-24 w-full rounded-md border border-input bg-background p-2 font-mono text-xs"
            value={pasted}
            onChange={(event) => {
              setPasted(event.target.value);
            }}
          />
          <Button
            disabled={pasted.trim() === ""}
            onClick={() => {
              props.onToken(pasted.trim());
            }}
          >
            Sign in
          </Button>
          {props.problem === undefined ? null : <ProblemAlert problem={props.problem} />}
        </CardContent>
      </Card>
    </div>
  );
}

type Phase =
  | { kind: "signedOut"; problem?: Problem | undefined }
  | { kind: "loading" }
  | { kind: "ready"; access: Access; session: AuthSession };

export function App(): ReactNode {
  const [phase, setPhase] = useState<Phase>({ kind: "signedOut" });
  const [culture, setCulture] = useState("en");
  const [translator, setTranslator] = useState<Translator | undefined>();
  const [theme, setTheme] = useState<ThemeMode>("system");
  const [path, navigate] = usePath();
  // The client asks the backend for error texts in the culture chosen now, not the one at sign-in.
  const cultureRef = useRef(culture);
  useEffect(() => {
    cultureRef.current = culture;
  }, [culture]);

  useEffect(() => {
    applyTheme(document.documentElement, theme, window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, [theme]);

  useEffect(() => {
    let current = true;
    const fallback =
      culture === "cs"
        ? { ...shellMessages, ...sampleMessages, ...sampleMessagesCs }
        : { ...shellMessages, ...sampleMessages };
    loadTranslator(
      async (c) => (await fetch(`/api/v1/localization/resources/${c}`)).json(),
      culture,
      fallback,
    ).then(
      (loaded) => {
        if (current) {
          setTranslator(loaded);
        }
      },
      () => {
        // The backend is not reachable (the usual case: the frontend started first) or answered something else: the pages still render, with the texts the application carries, and the sign-in explains where the backend is expected.
        if (current) {
          setTranslator(createTranslator({ culture, messages: {}, fallback }));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [culture]);

  async function signIn(token: string): Promise<void> {
    setPhase({ kind: "loading" });
    const session = createStaticAuthSession(token, { subject: subjectOf(token) });
    const client = createClient({
      baseUrl: "",
      getToken: session.getToken,
      getLanguage: () => cultureRef.current,
    });
    setClient(client);
    try {
      const access = await loadAccess(() => client.get("/api/v1/me/access"));
      setPhase({ kind: "ready", access, session });
    } catch (error) {
      setClient(undefined);
      setPhase({ kind: "signedOut", problem: problemOf(error) });
    }
  }

  // Behind a proxy the person is signed in or not before the page loads: the access is loaded at once, and a 401 ends the session, which sends the browser to the proxy's login page.
  // Created once: a ref's initial value would be computed again on every render.
  const [proxySessionValue] = useState(() =>
    proxyMode ? createProxySession({ loginUrl: proxyLoginUrl, logoutUrl: proxyLogoutUrl }) : undefined,
  );
  const proxySession = useRef(proxySessionValue);
  useEffect(() => {
    const session = proxySession.current;
    if (session === undefined) {
      return;
    }
    let current = true;
    setPhase({ kind: "loading" });
    const client = createClient({
      baseUrl: "",
      credentials: "include",
      getLanguage: () => cultureRef.current,
      onUnauthorized: () => session.invalidate?.(),
    });
    setClient(client);
    loadAccess(() => client.get("/api/v1/me/access")).then(
      (access) => {
        if (current) {
          setPhase({ kind: "ready", access, session });
        }
      },
      (error: unknown) => {
        if (current) {
          setClient(undefined);
          setPhase({ kind: "signedOut", problem: problemOf(error) });
        }
      },
    );
    return () => {
      current = false;
    };
  }, []);

  async function signOut(): Promise<void> {
    if (phase.kind === "ready") {
      await phase.session.signOut();
    }
    setClient(undefined);
    setPhase({ kind: "signedOut" });
  }

  useEffect(() => {
    if (phase.kind === "ready" && (path === "/" || path === "")) {
      const first = registry.menu(phase.access)[0];
      const route = registry.routes(phase.access).find((r) => r.id === first?.route);
      if (route !== undefined) {
        navigate(route.path);
      }
    }
  }, [phase, path, navigate]);

  const controls = (
    <div className="fixed bottom-3 right-3 flex gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setCulture(culture === "en" ? "cs" : "en");
        }}
      >
        {culture === "en" ? "Česky" : "English"}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setTheme(theme === "dark" ? "light" : "dark");
        }}
      >
        {theme === "dark" ? "Light" : "Dark"}
      </Button>
    </div>
  );

  if (translator === undefined) {
    return (
      <div className="p-8">
        <Spinner label="Loading…" />
      </div>
    );
  }

  return (
    <I18nProvider translator={translator}>
      {phase.kind === "signedOut" && proxySession.current !== undefined ? (
        <ProxySignIn
          problem={phase.problem?.status === 401 ? undefined : phase.problem}
          onSignIn={() => {
            void proxySession.current?.signIn();
          }}
        />
      ) : phase.kind === "signedOut" ? (
        <SignIn
          problem={phase.problem}
          onToken={(token) => {
            void signIn(token);
          }}
        />
      ) : phase.kind === "loading" ? (
        <div className="p-8">
          <Spinner label="Loading…" />
        </div>
      ) : (
        <AuthProvider session={phase.session}>
          <AccessProvider access={phase.access}>
            <Shell
              registry={registry}
              access={phase.access}
              path={path}
              onNavigate={navigate}
              title="Eolent sample"
              user={phase.session.getUser()}
              onSignOut={() => {
                void signOut();
              }}
            />
          </AccessProvider>
        </AuthProvider>
      )}
      {controls}
      {phase.kind === "ready" || !import.meta.env.DEV ? null : (
        <Alert className="mx-auto mt-4 max-w-xl">
          <AlertTitle>Development</AlertTitle>
          <AlertDescription>
            The backend is expected at the address in EOLENT_API_URL (default http://localhost:18080).
          </AlertDescription>
        </Alert>
      )}
    </I18nProvider>
  );
}
