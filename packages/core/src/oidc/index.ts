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
  readonly events: {
    readonly addUserLoaded: (callback: () => void) => void;
    readonly addUserUnloaded: (callback: () => void) => void;
    readonly addAccessTokenExpired: (callback: () => void) => void;
    readonly addSilentRenewError: (callback: () => void) => void;
  };
}

export interface OidcUser {
  readonly access_token: string;
  readonly expired?: boolean | undefined;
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
   * With neither, the session does not renew: the token expires and `getToken` then returns undefined, so the user signs in again.
   */
  readonly silentRedirectUri?: string;
  /** Default `openid profile`. Add the scope your API needs. */
  readonly scope?: string;
  /** For tests and special set-ups: a ready-made manager in place of one built from the options above. */
  readonly manager?: OidcManager;
}

function toUser(user: OidcUser | null | undefined): AuthUser | undefined {
  if (user === null || user === undefined || user.expired === true) {
    return undefined;
  }
  const { sub, name, email } = user.profile;
  return { subject: sub, ...(name === undefined ? {} : { name }), ...(email === undefined ? {} : { email }) };
}

/**
 * An {@link AuthSession} over oidc-client-ts: authorization code flow with PKCE, tokens kept in the browser's sessionStorage (so script running in the page can read them: keep the application free of injected script), silent renewal by the library when the options allow it (see `silentRedirectUri`).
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
        automaticSilentRenew:
          options.silentRedirectUri !== undefined ||
          (options.scope ?? "").split(" ").includes("offline_access"),
        userStore: new WebStorageStateStore({ store: window.sessionStorage }),
      }),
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
  // Reads the stored user, and keeps only the newest read: a slow read that was started before a sign-in or a sign-out finished must not overwrite their result.
  const read = async (): Promise<OidcUser | null> => {
    const started = ++sequence;
    const found = await manager.getUser();
    if (started !== sequence) {
      return found;
    }
    const before = current;
    apply(found);
    // A stored user that has already expired (the page was reloaded after the token ran out) is a lost session as well; the library does not remove it.
    if (current === undefined && (before !== undefined || found?.expired === true)) {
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
  refresh();

  return {
    // Reads the stored user on every call, so the expiry is the library's at this moment, not at the time of an earlier read; the library renews in the background before expiry.
    getToken: async () => {
      const found = await read();
      return found === null || found.expired === true ? undefined : found.access_token;
    },
    getUser: () => current,
    hasEnded: () => ended,
    invalidate: async () => {
      const wasSignedIn = current !== undefined;
      sequence += 1;
      try {
        await manager.removeUser();
      } finally {
        apply(null);
        ended = ended || wasSignedIn;
        notify();
      }
    },
    signIn: (returnTo) => manager.signinRedirect(returnTo === undefined ? undefined : { state: returnTo }),
    completeSignIn: async (url) => {
      const signedIn = await manager.signinCallback(url);
      sequence += 1;
      apply(signedIn);
      ended = current === undefined && ended;
      notify();
      const state = signedIn?.state;
      return typeof state === "string" ? state : undefined;
    },
    signOut: async () => {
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
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function adapt(manager: UserManager): OidcManager {
  const asUser = (user: User | null | undefined): OidcUser | null =>
    user === null || user === undefined
      ? null
      : {
          access_token: user.access_token,
          expired: user.expired,
          state: user.state,
          profile: user.profile,
        };
  return {
    getUser: async () => asUser(await manager.getUser()),
    signinRedirect: (args) => manager.signinRedirect(args),
    signinCallback: async (url) => asUser(await manager.signinCallback(url)) ?? undefined,
    signoutRedirect: () => manager.signoutRedirect(),
    removeUser: () => manager.removeUser(),
    events: {
      addUserLoaded: (cb) => {
        manager.events.addUserLoaded(cb);
      },
      addUserUnloaded: (cb) => {
        manager.events.addUserUnloaded(cb);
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
