import type { AuthSession, AuthUser } from "../auth.ts";

export interface ProxySessionOptions {
  /** Where the proxy signs a person in, an absolute URL or a path of this origin. The session adds the address to come back to as the query parameter {@link returnParameter}. */
  readonly loginUrl: string;
  /** Where the proxy signs a person out. Without it `signOut` only forgets the user in this page: the proxy's own session stays, so the next request is still made as that person. */
  readonly logoutUrl?: string | undefined;
  /** The name of the query parameter of {@link loginUrl} that carries the address to come back to; `returnTo` by default. */
  readonly returnParameter?: string | undefined;
  /**
   * The loop guard: a refusal (`invalidate`) sends the browser to the login page unless it has already been sent there {@link loopGuardRedirects} times within this many milliseconds; 30 seconds by default. A proxy
   * that keeps answering `401` right after a sign-in (a misconfiguration) would otherwise send the browser round in a loop; then the session only ends and the application shows its own way to sign in, which
   * calls `signIn`.
   */
  readonly loopGuardMs?: number | undefined;
  /** How many automatic redirects to the login page the loop guard lets through within {@link loopGuardMs}; 3 by default. */
  readonly loopGuardRedirects?: number | undefined;
  /** Goes to an address; `window.location.assign` by default. For tests. */
  readonly navigate?: ((url: string) => void) | undefined;
  /** Where the time of the last redirect to the login page is kept, across the page load the redirect causes; `sessionStorage` by default, memory when there is none. */
  readonly storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined;
  /** The clock, in milliseconds since the epoch; for tests. */
  readonly now?: (() => number) | undefined;
  /** The current address, for the default address to come back to and to resolve a relative {@link loginUrl}; `window.location.href` by default. For tests. */
  readonly location?: (() => string) | undefined;
}

/** An {@link AuthSession} behind a proxy, with `setUser` for what the application learnt about the person (from an endpoint of its proxy, say). */
export interface ProxySession extends AuthSession {
  /** Sets who is signed in, for the UI only; it decides nothing. */
  readonly setUser: (user: AuthUser) => void;
}

const redirectKey = "eolent.proxy-session.redirects";

/** The person of a proxy session before the application has said who it is: signed in, name unknown. */
export const unknownProxyUser: AuthUser = { subject: "" };

function defaultStorage(): ProxySessionOptions["storage"] {
  try {
    return (globalThis as { sessionStorage?: Storage }).sessionStorage;
  } catch {
    return undefined;
  }
}

/**
 * The sign-in of an application served behind a same-origin proxy that signs people in and adds the bearer token to the requests it passes on (an auth gateway, or a company's own proxy). The browser holds only
 * the proxy's session cookie, which this session never reads: `getToken` is always undefined, and the API client is created with `credentials: "include"` so the cookie goes with each request.
 *
 * Whether somebody is signed in is known only from the answers: the session starts as signed in (with {@link unknownProxyUser} until `setUser`), and a `401` (the application's `onUnauthorized` calls
 * `invalidate`) ends it and sends the browser to the login page with the current address to come back to, unless the loop guard has seen too many such redirects lately (then the session stays ended and
 * the application offers `signIn`, which always goes). `signIn(returnTo?)` sends the browser to the login page; the proxy brings it back to the address itself, so `completeSignIn` has nothing to do. `signOut` goes to the logout page when there is one.
 * Nothing in it names a product: any proxy that follows the hub's token contract and has a login page fits.
 */
export function createProxySession(options: ProxySessionOptions): ProxySession {
  const storage = "storage" in options ? options.storage : defaultStorage();
  const now = options.now ?? ((): number => Date.now());
  const here = options.location ?? ((): string => window.location.href);
  const navigate =
    options.navigate ??
    ((url: string): void => {
      window.location.assign(url);
    });
  const parameter = options.returnParameter ?? "returnTo";
  const guard = options.loopGuardMs ?? 30_000;
  const allowed = options.loopGuardRedirects ?? 3;
  const listeners = new Set<() => void>();
  let user: AuthUser | undefined = unknownProxyUser;
  let ended = false;
  let memoryRedirects: number[] = [];

  const notify = (): void => {
    for (const listener of [...listeners]) {
      listener();
    }
  };

  // The times of the automatic redirects within the guard's window, kept across the page loads they cause.
  function recentRedirects(): number[] {
    let times = memoryRedirects;
    try {
      const text = storage?.getItem(redirectKey);
      const parsed: unknown = text === null || text === undefined ? undefined : JSON.parse(text);
      if (Array.isArray(parsed)) {
        times = parsed.filter(
          (value): value is number => typeof value === "number" && Number.isFinite(value),
        );
      }
    } catch {
      // Unreadable: the memory's count.
    }
    return times.filter((time) => now() - time < guard);
  }

  function rememberRedirect(): void {
    memoryRedirects = [...recentRedirects(), now()];
    try {
      storage?.setItem(redirectKey, JSON.stringify(memoryRedirects));
    } catch {
      // No storage: the guard lives in memory, which a page load forgets.
    }
  }

  // The address to come back to is a path of this origin: the proxy should not be asked to send the browser anywhere else.
  function returnPath(returnTo: string | undefined): string {
    const current = new URL(here());
    const target = new URL(returnTo ?? `${current.pathname}${current.search}${current.hash}`, current);
    return target.origin === current.origin ? `${target.pathname}${target.search}${target.hash}` : "/";
  }

  function goToLogin(returnTo: string | undefined): void {
    const url = new URL(options.loginUrl, here());
    url.searchParams.set(parameter, returnPath(returnTo));
    navigate(url.origin === new URL(here()).origin ? `${url.pathname}${url.search}${url.hash}` : url.href);
  }

  return {
    getToken: () => Promise.resolve(undefined),
    getUser: () => (ended ? undefined : user),
    setUser: (next) => {
      user = next;
      ended = false;
      notify();
    },
    signIn: (returnTo) => {
      goToLogin(returnTo);
      return Promise.resolve();
    },
    completeSignIn: () => Promise.resolve(undefined),
    signOut: () => {
      user = undefined;
      ended = false;
      notify();
      if (options.logoutUrl !== undefined) {
        navigate(options.logoutUrl);
      }
      return Promise.resolve();
    },
    hasEnded: () => ended,
    invalidate: () => {
      // One refusal per lost session: the parallel requests of a page all get 401 when the session goes, and only the first of them ends it and may send the browser to the login page.
      if (ended) {
        return Promise.resolve();
      }
      ended = true;
      notify();
      if (recentRedirects().length < allowed) {
        rememberRedirect();
        goToLogin(undefined);
      }
      return Promise.resolve();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
