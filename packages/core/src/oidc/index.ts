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
  };
}

export interface OidcUser {
  readonly access_token: string;
  readonly expired?: boolean | undefined;
  readonly url_state?: string | undefined;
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
 * An {@link AuthSession} over oidc-client-ts: authorization code flow with PKCE, tokens kept in memory-and-sessionStorage by the library's defaults for the session, silent renewal by the library.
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
        automaticSilentRenew: true,
        userStore: new WebStorageStateStore({ store: window.sessionStorage }),
      }),
    );
  let user: OidcUser | null = null;
  let loaded: Promise<void> | undefined;
  const listeners = new Set<() => void>();
  const notify = (): void => {
    [...listeners].forEach((listener) => {
      listener();
    });
  };
  const load = (): Promise<void> => {
    loaded ??= manager.getUser().then((found) => {
      user = found;
    });
    return loaded;
  };
  const refresh = (): void => {
    void manager.getUser().then((found) => {
      user = found;
      notify();
    });
  };
  manager.events.addUserLoaded(refresh);
  manager.events.addUserUnloaded(refresh);
  manager.events.addAccessTokenExpired(refresh);

  return {
    getToken: async () => {
      await load();
      return user === null || user.expired === true ? undefined : user.access_token;
    },
    getUser: () => toUser(user),
    signIn: (returnTo) => manager.signinRedirect(returnTo === undefined ? undefined : { state: returnTo }),
    completeSignIn: async (url) => {
      const signedIn = await manager.signinCallback(url);
      user = signedIn ?? null;
      loaded = Promise.resolve();
      notify();
      const state = signedIn?.url_state ?? signedIn?.state;
      return typeof state === "string" ? state : undefined;
    },
    signOut: async () => {
      await manager.removeUser();
      user = null;
      loaded = Promise.resolve();
      notify();
      await manager.signoutRedirect();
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
          url_state: user.url_state,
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
    },
  };
}
