import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import { ApiError, createClient } from "@eolent/api-client";
import type { Client, Problem } from "@eolent/api-client";
import { createErpClient } from "@eolent/api-client/erp";
import { createModuleRegistry, createStaticAuthSession, loadAccess } from "@eolent/core";
import type { Access, AuthSession } from "@eolent/core";
import { AccessProvider, AuthProvider } from "@eolent/core/react";
import { AuditClientProvider, auditMessages, auditModule } from "@eolent/audit";
import { IdentityClientProvider, identityMessages, identityModule } from "@eolent/identity";
import { InvoicingClientProvider, invoicingMessages, invoicingModule } from "@eolent/invoicing";
import { PartiesClientProvider, partiesMessages, partiesModule } from "@eolent/parties";
import {
  I18nProvider,
  ProblemAlert,
  Shell,
  createTranslator,
  loadTranslator,
  shellMessages,
} from "@eolent/shell";
import { TenantsClientProvider, tenantsMessages, tenantsModule } from "@eolent/tenants";
import type { NavigateOptions, Translator } from "@eolent/shell";
import { createMessageCatalog } from "@eolent/shell/data";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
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
import {
  browserStore,
  preferenceKeys,
  readCulture,
  readPreference,
  readTheme,
  writePreference,
} from "../preferences.ts";

// The modules are registered once, the way any application registers them: their routes and menu entries into the registry, their texts into the catalog.
const registry = createModuleRegistry<ComponentType>();
registry.register(partiesModule());
registry.register(invoicingModule());
// The platform modules the backend serves too: the screens of the identity, tenants and audit modules.
registry.register(identityModule());
registry.register(tenantsModule());
registry.register(auditModule());
const catalog = createMessageCatalog();
catalog.register("parties", partiesMessages);
catalog.register("invoicing", invoicingMessages);
catalog.register("identity", identityMessages);
catalog.register("tenants", tenantsMessages);
catalog.register("audit", auditMessages);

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
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as {
      tenant_id?: string;
    };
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
      <Page title="Eolent sales invoicing">
        <Text size="base" tone="muted">
          Sign in with a test token of the erp sample backend.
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
  | {
      kind: "ready";
      access: Access;
      session: AuthSession;
      client: ReturnType<typeof createErpClient>;
      platform: Client;
    };

export function App(): ReactNode {
  // The token lives in sessionStorage (it ends with the tab, like the test token it is); the language and the theme in localStorage. sessionStorage is not a secure credential store: any script in the page can read it. That is acceptable for the test tokens of this sample only; a real application signs in with `@eolent/core/oidc` and a Content-Security-Policy, and does not copy this.
  const [savedToken] = useState(() => readPreference(browserStore("session"), preferenceKeys.token));
  const [phase, setPhase] = useState<Phase>(
    savedToken === undefined ? { kind: "signedOut" } : { kind: "loading" },
  );
  const [culture, setCulture] = useState<string>(() =>
    readCulture(browserStore("local"), window.navigator.languages),
  );
  const [translator, setTranslator] = useState<Translator | undefined>();
  const [theme, setTheme] = useState<ThemeMode>(() => readTheme(browserStore("local")));
  const [path, search, navigate] = usePath();
  const cultureRef = useRef(culture);
  useEffect(() => {
    cultureRef.current = culture;
  }, [culture]);

  useEffect(() => {
    applyTheme(document.documentElement, theme, window.matchMedia("(prefers-color-scheme: dark)").matches);
    writePreference(browserStore("local"), preferenceKeys.theme, theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = culture;
    writePreference(browserStore("local"), preferenceKeys.culture, culture);
  }, [culture]);

  const fallback = useMemo(() => ({ ...shellMessages, ...catalog.forCulture(culture) }), [culture]);
  useEffect(() => {
    let current = true;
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
        // The backend is not reachable or answered something else: the pages still render with the texts of the modules.
        if (current) {
          setTranslator(createTranslator({ culture, messages: {}, fallback }));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [culture, fallback]);

  async function signIn(token: string, restoring = false): Promise<void> {
    setPhase({ kind: "loading" });
    const session = createStaticAuthSession(token, { subject: subjectOf(token) });
    // The tenant a host operator acts within (X-Eolent-Tenant); none for a tenant user, whose token names its tenant.
    let tenant: string | undefined;
    const client = createErpClient({
      baseUrl: "",
      getToken: session.getToken,
      getTenant: () => tenant,
      getLanguage: () => cultureRef.current,
    });
    // The platform modules (identity, tenants, audit) are typed with the default client: their operations are the same in every host, this one included.
    const platform = createClient({
      baseUrl: "",
      getToken: session.getToken,
      getTenant: () => tenant,
      getLanguage: () => cultureRef.current,
    });
    try {
      if (isHostToken(token)) {
        // A host operator acts within the newest tenant of the deployment (the order the list has); the tenants list itself is host-level and needs no tenant.
        const first = await platform.get("/api/v1/tenants", { query: { limit: 1 } });
        tenant = first.items[0]?.id;
      }
      const access = await loadAccess(() => client.get("/api/v1/me/access", {}));
      writePreference(browserStore("session"), preferenceKeys.token, token);
      setPhase({ kind: "ready", access, session, client, platform });
    } catch (error) {
      // Only a refusal of the token drops it: one kept from an earlier visit is expired or from another backend run (the sample issues new ones at every start), so the page asks again, quietly. A network failure or a 5xx keeps it, and the page shows the problem.
      const refused = error instanceof ApiError && (error.status === 401 || error.status === 403);
      if (refused) {
        writePreference(browserStore("session"), preferenceKeys.token, undefined);
      }
      setPhase({ kind: "signedOut", problem: restoring && refused ? undefined : problemOf(error) });
    }
  }

  const restored = useRef(false);
  useEffect(() => {
    if (savedToken !== undefined && !restored.current) {
      restored.current = true;
      void signIn(savedToken, true);
    }
    // Runs once, on the first render: the token is read at start-up and not again.
  }, []);

  async function signOut(): Promise<void> {
    // The saved token goes first, so a sign-out that fails still never signs the user back in at the next reload.
    writePreference(browserStore("session"), preferenceKeys.token, undefined);
    try {
      if (phase.kind === "ready") {
        await phase.session.signOut();
      }
    } finally {
      setPhase({ kind: "signedOut" });
    }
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

  // The language and theme switches: in the header of the shell when signed in, at the top of the sign-in page otherwise (never floating over the content).
  const preferences = (
    <>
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
    </>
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
            <PartiesClientProvider client={phase.client}>
              <InvoicingClientProvider client={phase.client}>
                <IdentityClientProvider client={phase.platform}>
                  <TenantsClientProvider client={phase.platform}>
                    <AuditClientProvider client={phase.platform}>
                      <Shell
                        registry={registry}
                        access={phase.access}
                        path={path}
                        search={search}
                        onNavigate={navigate}
                        title="Eolent sales invoicing"
                        actions={preferences}
                        user={phase.session.getUser()}
                        onSignOut={() => {
                          void signOut();
                        }}
                      />
                    </AuditClientProvider>
                  </TenantsClientProvider>
                </IdentityClientProvider>
              </InvoicingClientProvider>
            </PartiesClientProvider>
          </AccessProvider>
        </AuthProvider>
      ) : (
        <>
          {phase.kind === "signedOut" ? (
            <Standalone padding="md">
              <Stack direction="horizontal" gap="sm" justify="end">
                {preferences}
              </Stack>
            </Standalone>
          ) : null}
          {/* Until the application is ready, its development notice follows the sign-in page or the spinner, the lg gap below it. */}
          <Stack gap="lg">
            {phase.kind === "signedOut" ? (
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
                    The backend is expected at the address in EOLENT_ERP_API_URL (default
                    http://localhost:18081).
                  </AlertDescription>
                </Alert>
              </Standalone>
            ) : null}
          </Stack>
        </>
      )}
    </I18nProvider>
  );
}
