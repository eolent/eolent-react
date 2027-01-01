import { UserManager, WebStorageStateStore } from "oidc-client-ts";
import type { User } from "oidc-client-ts";
import type { AuthSession, AuthUser } from "../auth.ts";

/** The part of oidc-client-ts's `UserManager` that the session uses; a test supplies a fake. */
export interface OidcManager {
  readonly getUser: () => Promise<OidcUser | null>;
  readonly signinRedirect: (args?: { state?: unknown }) => Promise<void>;
  readonly signinCallback: (url?: string) => Promise<OidcUser | undefined>;
  readonly signoutRedirect: () => Promise<void>;
  readonly removeUser: () => Promise<void>;
  /** Renews the stored user without leaving the page. Absent when the session cannot renew. */
  readonly signinSilent?: () => Promise<OidcUser | undefined>;
  readonly events: {
    readonly addUserLoaded: (callback: () => void) => void;
    readonly addUserUnloaded: (callback: () => void) => void;
    readonly addAccessTokenExpiring?: (callback: () => void) => void;
    readonly addAccessTokenExpired: (callback: () => void) => void;
    readonly addSilentRenewError: (callback: () => void) => void;
  };
}

export interface OidcUser {
  readonly access_token: string;
  readonly expired?: boolean | undefined;
  /** Seconds left of the access token's life; absent when the provider does not say. */
  readonly expires_in?: number | undefined;
  readonly refresh_token?: string | undefined;
  readonly state?: unknown;
  readonly profile: {
    readonly sub: string;
    readonly name?: string | undefined;
    readonly email?: string | undefined;
  };
}

export interface OidcSessionOptions {
  /** The identity provider's issuer URL; its discovery document is read from it. */
  readonly authority: string;
  readonly clientId: string;
  /** Where the identity provider sends the browser back to; the page there calls `completeSignIn(window.location.href)`. */
  readonly redirectUri: string;
  readonly postLogoutRedirectUri?: string;
  /**
   * Renewal without leaving the page. Either give the page that the library loads in a hidden frame for a silent renewal (it must call `signinSilentCallback()` of oidc-client-ts), or ask for the `offline_access` scope in `scope` so that the provider issues a refresh token and no page is needed.
   * The session renews shortly before the token expires, and also when a token is asked for, or the page is loaded, after the timer could not do it (a reload, a computer that slept).
   * With neither, the session does not renew: the token expires and `getToken` then returns undefined, so the user signs in again.
   */
  readonly silentRedirectUri?: string;
  /** Default `openid profile`. Add the scope your API needs. */
  readonly scope?: string;
  /** For tests and special set-ups: a ready-made manager in place of one built from the options above. */
  readonly manager?: OidcManager;
}

// A token asked for this close to its end is renewed before it is handed out. It is inside the last minute, in which the timer of the library normally renews, so it acts only when that timer did not.
const renewAheadSeconds = 30;
// After a renewal that failed without an answer of the provider (no network), the next attempt waits this long.
const retryAfterMilliseconds = 5000;

function toUser(user: OidcUser | null | undefined): AuthUser | undefined {
  if (user === null || user === undefined || user.expired === true) {
    return undefined;
  }
  const { sub, name, email } = user.profile;
  return { subject: sub, ...(name === undefined ? {} : { name }), ...(email === undefined ? {} : { email }) };
}

/**
 * An {@link AuthSession} over oidc-client-ts: authorization code flow with PKCE, tokens kept in the browser's sessionStorage (so script running in the page can read them: keep the application free of injected script), silent renewal when the options allow it (see `silentRedirectUri`).
 * No oidc-client-ts type is part of the interface the application sees.
 */
export function createOidcSession(options: OidcSessionOptions): AuthSession {
  const manager: OidcManager =
    options.manager ??
    adapt(
      new UserManager({
        authority: options.authority,
        client_id: options.clientId,
        redirect_uri: options.redirectUri,
        ...(options.postLogoutRedirectUri === undefined
          ? {}
          : { post_logout_redirect_uri: options.postLogoutRedirectUri }),
        response_type: "code",
        scope: options.scope ?? "openid profile",
        ...(options.silentRedirectUri === undefined
          ? {}
          : { silent_redirect_uri: options.silentRedirectUri }),
        // The session renews by itself (below), one attempt at a time: a second renewer would send the same refresh token twice, and a provider that rotates them refuses the second.
        automaticSilentRenew: false,
        // A sign-out waits for a renewal in flight, so a request to the provider that hangs must end by itself.
        requestTimeoutInSeconds: 10,
        userStore: new WebStorageStateStore({ store: window.sessionStorage }),
      }),
      options.silentRedirectUri !== undefined || (options.scope ?? "").split(" ").includes("offline_access"),
    );
  // The user as the UI sees it is kept as one object and replaced only when the stored user changes, because `useSyncExternalStore` compares snapshots by identity.
  let current: AuthUser | undefined;
  // True when a user that was signed in is gone without a sign-out: an expired token, a refused renewal, a token the backend refused. It ends with the next sign-in.
  let ended = false;
  let sequence = 0;
  const listeners = new Set<() => void>();
  const notify = (): void => {
    [...listeners].forEach((listener) => {
      listener();
    });
  };
  const apply = (user: OidcUser | null | undefined): OidcUser | null => {
    const next = toUser(user);
    const changed =
      next?.subject !== current?.subject || next?.name !== current?.name || next?.email !== current?.email;
    if (changed) {
      current = next;
    }
    return user ?? null;
  };
  // The one renewal in flight; it never rejects.
  let renewing: Promise<OidcUser | null> | undefined;
  // What the provider refused to renew (the refresh token, or without one the access token of the session): it is not asked again. A duplicated tab starts with the same refresh token, so with a provider that rotates them one of the two tabs ends here.
  let refused: string | undefined;
  // The last renewal got no answer (no network): the session is not lost, it can still be renewed.
  let unanswered = false;
  let failedAt = Number.NEGATIVE_INFINITY;
  // Above zero while a sign-in is completed or the user is removed: a renewal then would store a user over the result.
  let paused = 0;
  const credential = (user: OidcUser): string => user.refresh_token ?? user.access_token;
  const renew = (stored: OidcUser): Promise<OidcUser | null> => {
    if (renewing !== undefined) {
      return renewing;
    }
    if (
      manager.signinSilent === undefined ||
      paused > 0 ||
      credential(stored) === refused ||
      Date.now() - failedAt < retryAfterMilliseconds
    ) {
      return Promise.resolve(stored);
    }
    renewing = manager
      .signinSilent()
      .then(
        (renewed) => {
          if (renewed === undefined) {
            failedAt = Date.now();
            return stored;
          }
          unanswered = false;
          // Applied here, not only by the event of the library, so that whoever waited for the token sees the user too.
          const before = current;
          apply(renewed);
          ended = false;
          if (before !== current) {
            notify();
          }
          return renewed;
        },
        (error: unknown) => {
          // `ErrorResponse` is the provider's own refusal; anything else may work at the next attempt.
          unanswered = !(error instanceof Error && error.name === "ErrorResponse");
          if (!unanswered) {
            refused = credential(stored);
          }
          failedAt = Date.now();
          return stored;
        },
      )
      .finally(() => {
        renewing = undefined;
      });
    return renewing;
  };
  // With a refresh token or with a hidden frame alike; `renew` does nothing for a session that cannot renew.
  const due = (user: OidcUser): boolean =>
    user.expired === true || (user.expires_in !== undefined && user.expires_in <= renewAheadSeconds);
  const withoutRenewal = async <T>(action: () => Promise<T>): Promise<T> => {
    paused += 1;
    try {
      await renewing;
      return await action();
    } finally {
      paused -= 1;
    }
  };
  // Reads the stored user, and keeps only the newest read: a slow read that was started before a sign-in or a sign-out finished must not overwrite their result.
  const read = async (): Promise<OidcUser | null> => {
    const started = ++sequence;
    let found = await manager.getUser();
    if (found !== null && due(found)) {
      found = await renew(found);
    }
    if (started !== sequence) {
      return found;
    }
    const before = current;
    apply(found);
    // A stored user that has already expired (the page was reloaded after the token ran out) is a lost session as well; the library does not remove it.
    if (current === undefined && !unanswered && (before !== undefined || found?.expired === true)) {
      ended = true;
    }
    if (before !== current) {
      notify();
    }
    return found;
  };
  const refresh = (): void => {
    read().catch(() => {
      // A failed read keeps what is known; the next token request reads again.
    });
  };
  manager.events.addUserLoaded(refresh);
  manager.events.addUserUnloaded(refresh);
  manager.events.addAccessTokenExpired(refresh);
  manager.events.addSilentRenewError(refresh);
  // The timer of the library says that the token is about to expire.
  manager.events.addAccessTokenExpiring?.(() => {
    manager
      .getUser()
      .then((user) => (user === null ? undefined : renew(user)))
      .catch(() => {
        // A failed read: the next token request reads and renews.
      });
  });
  refresh();

  return {
    // Reads the stored user on every call, so the expiry is the library's at this moment, not at the time of an earlier read; the library renews in the background before expiry.
    getToken: async () => {
      const found = await read();
      return found === null || found.expired === true ? undefined : found.access_token;
    },
    getUser: () => current,
    hasEnded: () => ended,
    invalidate: () =>
      withoutRenewal(async () => {
        const wasSignedIn = current !== undefined;
        sequence += 1;
        try {
          await manager.removeUser();
        } finally {
          apply(null);
          ended = ended || wasSignedIn;
          notify();
        }
      }),
    signIn: (returnTo) => manager.signinRedirect(returnTo === undefined ? undefined : { state: returnTo }),
    completeSignIn: async (url) => {
      const signedIn = await withoutRenewal(() => manager.signinCallback(url));
      sequence += 1;
      apply(signedIn);
      ended = current === undefined && ended;
      notify();
      const state = signedIn?.state;
      return typeof state === "string" ? state : undefined;
    },
    signOut: () =>
      withoutRenewal(async () => {
        // The library builds the end-session request from the stored user (its id token is the hint) and removes the user itself; removing it first would lose the hint.
        try {
          await manager.signoutRedirect();
        } catch (error) {
          // The provider could not be asked (no end-session endpoint, a request that cannot be built): the user still leaves locally, and the error goes on to the caller.
          await manager.removeUser().catch(() => undefined);
          throw error;
        } finally {
          sequence += 1;
          apply(null);
          ended = false;
          notify();
        }
      }),
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function adapt(manager: UserManager, renews: boolean): OidcManager {
  const asUser = (user: User | null | undefined): OidcUser | null =>
    user === null || user === undefined
      ? null
      : {
          access_token: user.access_token,
          expired: user.expired,
          expires_in: user.expires_in,
          refresh_token: user.refresh_token,
          state: user.state,
          profile: user.profile,
        };
  return {
    getUser: async () => asUser(await manager.getUser()),
    signinRedirect: (args) => manager.signinRedirect(args),
    signinCallback: async (url) => asUser(await manager.signinCallback(url)) ?? undefined,
    signoutRedirect: () => manager.signoutRedirect(),
    ...(renews ? { signinSilent: async () => asUser(await manager.signinSilent()) ?? undefined } : {}),
    removeUser: () => manager.removeUser(),
    events: {
      addUserLoaded: (cb) => {
        manager.events.addUserLoaded(cb);
      },
      addUserUnloaded: (cb) => {
        manager.events.addUserUnloaded(cb);
      },
      addAccessTokenExpiring: (cb) => {
        manager.events.addAccessTokenExpiring(cb);
      },
      addAccessTokenExpired: (cb) => {
        manager.events.addAccessTokenExpired(cb);
      },
      addSilentRenewError: (cb) => {
        manager.events.addSilentRenewError(cb);
      },
    },
  };
}
