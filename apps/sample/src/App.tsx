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
  CulturePicker,
  chooseCulture,
  loadShellMessages,
} from "@eolent/shell";
import type { NavigateOptions, Translator } from "@eolent/shell";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  CornerActions,
  Label,
  Page,
  Spinner,
  Stack,
  Standalone,
  Text,
  Textarea,
  applyTheme,
} from "@eolent/ui";
import type { ThemeMode } from "@eolent/ui";
import { BenchClientProvider, createBenchClient } from "./gadgets/client.tsx";
import type { BenchClient } from "./gadgets/client.tsx";
import { createSampleRegistry, getClient, sampleMessages, sampleMessagesCs, setClient } from "./modules.tsx";
import { PlatformProviders, platformCatalog } from "./platform.tsx";

const registry = createSampleRegistry();

// Behind a same-origin proxy that signs people in and adds the bearer token (`VITE_EOLENT_AUTH=proxy`), the sample has no sign-in page of its own: the proxy's login page and logout page do it, and a 401 sends the browser back
// to the login page. The end-to-end tests run it so behind e2e/test-proxy.ts.
const proxyMode = import.meta.env.VITE_EOLENT_AUTH === "proxy";
const proxyLoginUrl = (import.meta.env.VITE_EOLENT_LOGIN_URL as string | undefined) ?? "/login";
const proxyLogoutUrl = (import.meta.env.VITE_EOLENT_LOGOUT_URL as string | undefined) ?? "/logout";

/** The path and the query string of the address, and a move that may replace the history entry (the filters of a list are typed into it). */
function usePath(): [string, string, (path: string, options?: NavigateOptions) => void] {
  const [path, setPath] = useState(window.location.pathname);
  const [search, setSearch] = useState(window.location.search);
  useEffect(() => {
    const onPop = (): void => {
      setPath(window.location.pathname);
      setSearch(window.location.search);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
    };
  }, []);
  const navigate = useCallback((next: string, options?: NavigateOptions) => {
    if (options?.replace === true) {
      window.history.replaceState(null, "", next);
    } else {
      window.history.pushState(null, "", next);
    }
    // The address as the browser has it now.
    setPath(window.location.pathname);
    setSearch(window.location.search);
  }, []);
  return [path, search, navigate];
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

/**
 * Whether the token is a host principal's: it names no tenant (spec/tenancy.md section 1). `GET /api/v1/me/access` is tenant-scoped, so a host principal reads its access within a tenant that it names in
 * `X-Eolent-Tenant` (spec/permissions.md section 4), which needs the tenant-switching permission. Reading the claim only chooses what to ask; the backend decides what the token may do.
 */
function isHostToken(token: string): boolean {
  try {
    const payload = token.split(".")[1] ?? "";
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { tenant_id?: string };
    return claims.tenant_id === undefined;
  } catch {
    return false;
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
    <Standalone narrow>
      <Page title="Eolent sample">
        <Text size="base" tone="muted">
          The proxy in front of this application signs you in.
        </Text>
        <Button onClick={props.onSignIn}>Sign in</Button>
        {props.problem === undefined ? null : <ProblemAlert problem={props.problem} />}
      </Page>
    </Standalone>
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
    <Standalone narrow>
      <Page title="Eolent sample">
        <Text size="base" tone="muted">
          Sign in with a test token of the sample backend. The backend prints no password: it issues tokens
          for its fixture tenants at every start.
        </Text>
        {Object.keys(dev).length > 0 ? (
          <Stack direction="horizontal" gap="sm" wrap>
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
          </Stack>
        ) : null}
        <Label htmlFor="token">Or paste a token</Label>
        <Textarea
          id="token"
          mono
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
      </Page>
    </Standalone>
  );
}

type Phase =
  | { kind: "signedOut"; problem?: Problem | undefined }
  | { kind: "loading" }
  | { kind: "ready"; access: Access; session: AuthSession; bench: BenchClient };

const cultureKey = "eolent.culture";

function readStoredCulture(): string | null {
  try {
    return window.localStorage.getItem(cultureKey);
  } catch {
    return null;
  }
}

export function App(): ReactNode {
  const [phase, setPhase] = useState<Phase>({ kind: "signedOut" });
  // The language: the person's choice (kept in this browser), else the browser's, matched with the languages the kit offers.
  const [culture, setCulture] = useState(() =>
    chooseCulture(readStoredCulture(), window.navigator.languages),
  );
  const changeCulture = useCallback((next: string) => {
    try {
      window.localStorage.setItem(cultureKey, next);
    } catch {
      // A browser that keeps nothing still changes the language for this visit.
    }
    setCulture(next);
  }, []);
  const [translator, setTranslator] = useState<Translator | undefined>();
  const [theme, setTheme] = useState<ThemeMode>("system");
  const [path, search, navigate] = usePath();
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
    const load = async (): Promise<Translator> => {
      const [shell] = await Promise.all([loadShellMessages(culture), platformCatalog.load(culture)]);
      const fallback = {
        ...shell,
        ...platformCatalog.forCulture(culture),
        ...sampleMessages,
        ...(culture === "cs" ? sampleMessagesCs : {}),
      };
      try {
        return await loadTranslator(
          async (c) => (await fetch(`/api/v1/localization/resources/${c}`)).json(),
          culture,
          fallback,
        );
      } catch {
        // The backend is not reachable (the usual case: the frontend started first) or answered something else: the pages still render, with the texts the application carries, and the sign-in explains where the backend is expected.
        return createTranslator({ culture, messages: {}, fallback });
      }
    };
    void load().then((loaded) => {
      if (current) {
        setTranslator(loaded);
      }
    });
    return () => {
      current = false;
    };
  }, [culture]);

  async function signIn(token: string): Promise<void> {
    setPhase({ kind: "loading" });
    const session = createStaticAuthSession(token, { subject: subjectOf(token) });
    // The tenant a host operator acts within (X-Eolent-Tenant); none for a tenant user, whose token names its tenant.
    let tenant: string | undefined;
    const options = {
      baseUrl: "",
      getToken: session.getToken,
      getTenant: () => tenant,
      getLanguage: () => cultureRef.current,
    };
    const client = createClient(options);
    setClient(client);
    try {
      // The deployment's tenancy is decided first, by reading the access without a tenant: a single-tenant deployment (hub ADR 0017) has no tenants module and ignores X-Eolent-Tenant, so nothing more is asked and the header is never sent.
      let access: Access;
      try {
        access = await loadAccess(() => client.get("/api/v1/me/access"));
      } catch (error) {
        // Only a host operator may retry: in a multi-tenant deployment its access is read within a tenant that it names in X-Eolent-Tenant (the newest tenant, the order the list has; the list itself is host-level and needs no tenant).
        if (!isHostToken(token)) {
          throw error;
        }
        const first = await client.get("/api/v1/tenants", { query: { limit: 1 } });
        tenant = first.items[0]?.id;
        access = await loadAccess(() => client.get("/api/v1/me/access"));
      }
      setPhase({ kind: "ready", access, session, bench: createBenchClient(options) });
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
    const options = {
      baseUrl: "",
      credentials: "include" as const,
      getLanguage: () => cultureRef.current,
      onUnauthorized: () => session.invalidate?.(),
    };
    const client = createClient(options);
    setClient(client);
    // A session that ends on a loaded page (a 401 after the loop guard has used up its redirects to the login page) shows the sign-in page instead of a shell whose requests all fail.
    const unsubscribe = session.subscribe(() => {
      if (current && session.hasEnded?.() === true) {
        setClient(undefined);
        setPhase({ kind: "signedOut" });
      }
    });
    loadAccess(() => client.get("/api/v1/me/access")).then(
      (access) => {
        if (current && session.hasEnded?.() !== true) {
          setPhase({ kind: "ready", access, session, bench: createBenchClient(options) });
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
      unsubscribe();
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
    <CornerActions>
      <CulturePicker culture={culture} onChange={changeCulture} />
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setTheme(theme === "dark" ? "light" : "dark");
        }}
      >
        {theme === "dark" ? "Light" : "Dark"}
      </Button>
    </CornerActions>
  );

  if (translator === undefined) {
    return (
      <Standalone>
        <Spinner label="Loading…" />
      </Standalone>
    );
  }

  return (
    <I18nProvider translator={translator}>
      {phase.kind === "ready" ? (
        <AuthProvider session={phase.session}>
          <AccessProvider access={phase.access}>
            <PlatformProviders client={getClient()}>
              <BenchClientProvider client={phase.bench}>
                <Shell
                  registry={registry}
                  access={phase.access}
                  path={path}
                  search={search}
                  onNavigate={navigate}
                  title="Eolent sample"
                  user={phase.session.getUser()}
                  onSignOut={() => {
                    void signOut();
                  }}
                />
              </BenchClientProvider>
            </PlatformProviders>
          </AccessProvider>
        </AuthProvider>
      ) : (
        // Until the application is ready, its development notice follows the sign-in page or the spinner, the lg gap below it.
        <Stack gap="lg">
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
          ) : (
            <Standalone>
              <Spinner label="Loading…" />
            </Standalone>
          )}
          {import.meta.env.DEV ? (
            <Standalone narrow padding="none">
              <Alert>
                <AlertTitle>Development</AlertTitle>
                <AlertDescription>
                  The backend is expected at the address in EOLENT_API_URL (default http://localhost:18080).
                </AlertDescription>
              </Alert>
            </Standalone>
          ) : null}
        </Stack>
      )}
      {controls}
    </I18nProvider>
  );
}
