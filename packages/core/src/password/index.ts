import type { AuthSession, AuthUser } from "../auth.ts";

/** What the application's login call returns: the token, who it is for, and (when the host says so) when it stops being valid. */
export interface PasswordLogin {
  readonly token: string;
  readonly user: AuthUser;
  /** When the token stops being valid, in milliseconds since the epoch. Without it the `exp` claim of the token is used, if the token is a JWT that has one. */
  readonly expiresAt?: number | undefined;
}

export interface PasswordSessionOptions<Credentials> {
  /**
   * The application's one call to its host: sends the credentials (an e-mail address and a password, whatever the host asks for) and returns the token. It rejects with an error whose message the form shows;
   * what the endpoint is and how its errors read are the host's business, which is why the kit does not make the request.
   */
  readonly login: (credentials: Credentials) => Promise<PasswordLogin>;
  /** Where the session is kept so that a reload keeps it; `sessionStorage` by default. Without any storage (or when it throws) the session lives in memory for the life of the page. */
  readonly storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined;
  /** The storage key; the default is `eolent.password-session`. */
  readonly storageKey?: string | undefined;
  /** The clock, in milliseconds since the epoch; for tests. */
  readonly now?: (() => number) | undefined;
}

/** An {@link AuthSession} that also signs in: `logIn(credentials)` calls the application's `login` and keeps the result. */
export interface PasswordSession<Credentials> extends AuthSession {
  readonly logIn: (credentials: Credentials) => Promise<void>;
}

interface Stored {
  readonly token: string;
  readonly user: AuthUser;
  readonly expires?: number;
}

/** The expiry of a JWT (its `exp` claim) in milliseconds since the epoch, or undefined when the token is not a JWT, has no `exp`, or cannot be read. */
export function jwtExpiry(token: string): number | undefined {
  try {
    const payload = token.split(".")[1];
    if (payload === undefined) {
      return undefined;
    }
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: unknown };
    return typeof json.exp === "number" && Number.isFinite(json.exp) ? json.exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

/** The longest delay `setTimeout` accepts (about 24.8 days); a longer wait is made in steps. */
const maxTimerDelay = 2_147_483_647;

function isStored(value: unknown): value is Stored {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as { token?: unknown; user?: unknown; expires?: unknown };
  const user = candidate.user as { subject?: unknown } | null | undefined;
  return (
    typeof candidate.token === "string" &&
    candidate.token !== "" &&
    typeof user === "object" &&
    user !== null &&
    typeof user.subject === "string" &&
    (candidate.expires === undefined || typeof candidate.expires === "number")
  );
}

function defaultStorage(): PasswordSessionOptions<unknown>["storage"] {
  try {
    return (globalThis as { sessionStorage?: Storage }).sessionStorage;
  } catch {
    return undefined;
  }
}

/**
 * The sign-in of a host that issues its own tokens: a person types a password into a form of the application, the application's `login` call returns a token, and this session keeps it.
 *
 * **The token is kept in `sessionStorage`, where any script that runs in the page can read it** (the OIDC session of `@eolent/core/oidc` has the same property): keep the page free of injected script (a Content-Security-Policy is the usual defence).
 * There is no renewal, no refresh token and no revocation: when the token expires or the host refuses it (`invalidate`), the session has ended and the person signs in again.
 *
 * A token with an expiry (`expiresAt` from `login`, else the JWT's `exp`) is dropped when it passes, the listeners are told at that moment (a timer), and `hasEnded()` is then true until the next sign-in. A token with no known expiry never ends by time:
 * it is kept until `signOut` or `invalidate`, so a host that wants a time limit puts `exp` in its tokens. `signIn` and `completeSignIn` do nothing (there is no redirect): the application shows its form whenever `getUser()` is undefined.
 * When the storage is missing or throws, `logIn` still succeeds and the session lives in memory (a reload signs out); a stored value that is not valid is ignored, and one past its expiry is dropped at once and counts as an ended session.
 * A failed `login` rejects and leaves the current session as it was. A `login` still waiting for the host when `signOut` or `invalidate` is called, or when another `logIn` begins, is ignored when it answers: only the latest sign-in can start a session.
 * It is meant for the browser (it uses `sessionStorage` and a timer); `storage: undefined` given on purpose keeps the session in memory only.
 */
export function createPasswordSession<Credentials>(
  options: PasswordSessionOptions<Credentials>,
): PasswordSession<Credentials> {
  // `storage: undefined` given on purpose means memory only; leaving the option out means sessionStorage.
  const storage = "storage" in options ? options.storage : defaultStorage();
  const key = options.storageKey ?? "eolent.password-session";
  const now = options.now ?? ((): number => Date.now());
  const listeners = new Set<() => void>();
  let ended = false;
  let current: Stored | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Counts the sign-ins and the endings of the session: a sign-in that was still waiting for its host when the person signed out, or when a later sign-in began, must not bring a session back.
  let generation = 0;

  const passed = (stored: Stored | undefined): boolean =>
    stored?.expires !== undefined && stored.expires <= now();

  function persist(next: Stored | undefined): void {
    try {
      if (next === undefined) {
        storage?.removeItem(key);
      } else {
        storage?.setItem(key, JSON.stringify(next));
      }
    } catch {
      // The storage is full, blocked or gone: the session lives in memory.
    }
  }

  // A token with a known expiry is dropped when it passes, and the listeners are told, so a page that is open at that moment stops showing the person (a read alone would not notify anyone).
  // A delay longer than the timers allow is waited out in steps.
  function schedule(): void {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }

    if (current?.expires === undefined) {
      return;
    }

    timer = setTimeout(
      () => {
        timer = undefined;
        if (passed(current)) {
          set(undefined, true);
        } else {
          schedule();
        }
      },
      Math.min(Math.max(current.expires - now(), 0), maxTimerDelay),
    );
  }

  function set(next: Stored | undefined, hasEnded: boolean): void {
    current = next;
    ended = hasEnded;
    persist(next);
    schedule();
    for (const listener of [...listeners]) {
      listener();
    }
  }

  try {
    const text = storage?.getItem(key);
    const restored: unknown = text === null || text === undefined ? undefined : JSON.parse(text);
    if (isStored(restored)) {
      if (passed(restored)) {
        ended = true;
        persist(undefined);
      } else {
        current = restored;
        schedule();
      }
    }
  } catch {
    // A stored value that cannot be read is no session.
  }

  return {
    getToken: () => {
      if (passed(current)) {
        set(undefined, true);
      }
      return Promise.resolve(current?.token);
    },
    // A read of the user never changes anything (it runs while a page renders): an expired session shows no user here and is dropped by the next `getToken`.
    getUser: () => (passed(current) ? undefined : current?.user),
    signIn: () => Promise.resolve(),
    completeSignIn: () => Promise.resolve(undefined),
    signOut: () => {
      generation += 1;
      set(undefined, false);
      return Promise.resolve();
    },
    hasEnded: () => ended || passed(current),
    invalidate: () => {
      generation += 1;
      set(undefined, true);
      return Promise.resolve();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    logIn: async (credentials) => {
      generation += 1;
      const mine = generation;
      const result = await options.login(credentials);
      if (mine !== generation) {
        // The person signed out, the host refused a token, or another sign-in began while this one waited: its answer is not wanted any more.
        return;
      }

      const expires = result.expiresAt ?? jwtExpiry(result.token);
      set({ token: result.token, user: result.user, ...(expires === undefined ? {} : { expires }) }, false);
    },
  };
}
