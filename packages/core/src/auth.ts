/** Who is signed in; only what the UI shows. The token is never part of it. */
export interface AuthUser {
  readonly subject: string;
  readonly name?: string;
  readonly email?: string;
}

/**
 * The sign-in of an application, as the kit sees it. The OIDC implementation is in `@eolent/core/oidc`; an application with another identity provider, or a test, supplies its own.
 * `getToken` is what the API client's `getToken` option takes.
 */
export interface AuthSession {
  /** The access token to send, or undefined when nobody is signed in. A renewable session renews it when it is about to expire. */
  readonly getToken: () => Promise<string | undefined>;
  readonly getUser: () => AuthUser | undefined;
  /** Starts signing in (a redirect, for OIDC). `returnTo` is the path to come back to. */
  readonly signIn: (returnTo?: string) => Promise<void>;
  /** Completes a sign-in from the URL the identity provider redirected back to; resolves with the `returnTo` of the sign-in, if there was one. */
  readonly completeSignIn: (url: string) => Promise<string | undefined>;
  readonly signOut: () => Promise<void>;
  /** Calls the listener when the user changes (sign-in, sign-out, expiry); returns the function that stops it. */
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * A session over a token the application already has: a test token of the sample, a token from a host that signs the user in elsewhere. It never renews it.
 * Not a way to sign in to a real identity provider.
 */
export function createStaticAuthSession(token: string | undefined, user?: AuthUser): AuthSession {
  let currentToken = token;
  let currentUser = token === undefined ? undefined : user;
  const listeners = new Set<() => void>();
  const notify = (): void => {
    [...listeners].forEach((listener) => {
      listener();
    });
  };
  return {
    getToken: () => Promise.resolve(currentToken),
    getUser: () => currentUser,
    signIn: () => Promise.reject(new Error("A static session cannot start a sign-in; give it a token.")),
    completeSignIn: () => Promise.resolve(undefined),
    signOut: () => {
      currentToken = undefined;
      currentUser = undefined;
      notify();
      return Promise.resolve();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
