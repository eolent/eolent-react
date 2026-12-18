# @eolent/core

Module registry, access model, tenant context and the AuthSession interface, with React bindings in `@eolent/core/react` and the OIDC sign-in in `@eolent/core/oidc`.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/core
```

```ts
import { createModuleRegistry } from "@eolent/core";
import { useAccess } from "@eolent/core/react";
```

## Using it

**The sign-in is an `AuthSession`** (`@eolent/core`), the only thing the rest of the kit knows about authentication: `getToken()` (what the API client's `getToken` option takes), `getUser()`, `signIn(returnTo?)`, `completeSignIn(url)`, `signOut()`, `subscribe(listener)` and, for a session that can end by itself, `hasEnded()` and `invalidate()`. Four implementations: `createOidcSession` of `@eolent/core/oidc` (authorization code with PKCE at an identity provider), `createPasswordSession` of `@eolent/core/password` (a host that issues its own tokens from a password form), `createProxySession` of `@eolent/core/proxy` (an application behind a same-origin proxy that signs people in and adds the token) and `createStaticAuthSession` (a token the application already has: tests and samples; it cannot sign in); an application with another way to sign in implements the interface itself. Wrap the application in `AuthProvider` of `@eolent/core/react`; pass `() => session.getToken()` to the API client.

```ts
import { createModuleRegistry, loadAccess } from "@eolent/core";
import { AccessProvider, Allowed, usePermission } from "@eolent/core/react";
```

A frontend module registers `{ name, routes, menu, create?, search? }` into a registry (`createModuleRegistry()`); `routes(access)` and `menu(access)` return only what the caller may see. The caller's access is `GET /api/v1/me/access` (`loadAccess`); `usePermission("Invoicing.Invoices.Read")` and `<Allowed permission="...">` ask it.

### A host that issues its own tokens: `@eolent/core/password`

**The token is kept in `sessionStorage`, where any script that runs in the page can read it, and there is no renewal, no refresh token and no revocation** (a Content-Security-Policy and a page free of injected script are the defence; when the token expires or the host refuses it the person signs in again). Use the OIDC session when you have an identity provider; use this one only when your host issues the tokens itself (`AddEolentOwnTokens` in the kernel).

You give `createPasswordSession` one function, the call to your host; it does the rest (keeps the token and the user, restores them after a reload, drops the token at its expiry, reports `hasEnded()`, implements `invalidate` and `signOut`). The form is yours: it calls `session.logIn(credentials)` and shows the error that `login` rejected with.

```tsx
import { createPasswordSession } from "@eolent/core/password";

type Credentials = { email: string; password: string };

export const session = createPasswordSession<Credentials>({
  login: async ({ email, password }) => {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) throw new Error("The e-mail address or the password is not right.");
    const body = (await response.json()) as { token: string; name: string; email: string };
    return { token: body.token, user: { subject: body.email, name: body.name, email: body.email } };
  },
});

// In the sign-in form (fields and buttons from @eolent/ui and @eolent/shell/forms):
//   try { await session.logIn({ email, password }); } catch (error) { setMessage((error as Error).message); }
// In the application: show the form while `useAuthUser()` is undefined; give `() => session.getToken()` to the API client.
```

The expiry is `expiresAt` from `login`, else the JWT's `exp` claim. A token with no known expiry never ends by time (it lasts until `signOut` or `invalidate`), so a host that wants a time limit puts `exp` in its tokens, or `login` returns `expiresAt`; an opaque token has no `exp` the session can read, so without `expiresAt` it stays valid in the page until the tab closes. A token with a known expiry is dropped when it passes, and the listeners (`useAuthUser`) are told at that moment. A failed `login` rejects and leaves the current session as it was; when `sessionStorage` is missing or throws, `logIn` still works and the session lives in memory (a reload signs out).

## API

### `@eolent/core`

- `createStaticAuthSession` (function): A session over a token the application already has: a test token of the sample, a token from a host that signs the user in elsewhere. It never renews it. Not a way to sign in to a real identity provider.
- `AuthSession` (interface): The sign-in of an application, as the kit sees it. The OIDC implementation is in `@eolent/core/oidc`; an application with another identity provider, or a test, supplies its own. `getToken` is what the API client's `getToken` option takes.
- `AuthUser` (interface): Who is signed in; only what the UI shows. The token is never part of it.
- `AccessFormatError` (class): Thrown when the access response does not have the documented shape, so a wrong backend fails loudly instead of showing wrong menus.
- `createAccess` (function): Builds the `Access` tests of a response.
- `loadAccess` (function): Loads the caller's access with a function that gets the endpoint's JSON body (the API client's `get`, a test double).
- `parseAccessResponse` (function): Reads a decoded JSON body as an access response, or throws `AccessFormatError`.
- `Access` (interface): The caller's access in one tenant, with the tests the UI needs. Permissions are matched exactly: the list the backend sends is already expanded.
- `AccessResponse` (interface): What `GET /api/v1/me/access` returns (spec/permissions.md section 4), with the optional `tenancy` and `userId` (the caller's own user record, which a screen of own records needs for "Mine"; a backend that does not send it leaves the feature out).
- `Tenancy` (type): `single` (one built-in tenant, no host principals, no tenants module) or `multi`; `Access.tenancy` and `Access.isSingleTenant` give it, and a missing or unknown value is `multi`.
- `Requirement` (interface): What a route or a menu item needs from the caller: a permission, a boolean feature, or both; `multiTenantOnly: true` hides it in a single-tenant deployment (the host's screens).
- `RegistryError` (class): Thrown when a registration is invalid or clashes with another, at registration time rather than at render time.
- `createModuleRegistry` (function): Creates an empty registry. A shell holds one; each frontend module registers into it once at start-up.
- `CreateDefinition` (interface): A "+ Create" entry a module contributes: a click goes to the list page of the route and asks it to open its create dialog (`?new=1`). `label` is a localization key.
- `MenuItemDefinition` (interface): A menu entry a module contributes. `label` is a localization key, never display text.
- `ModuleRegistration` (interface): What a frontend module registers: the counterpart of a backend module's manifest.
- `ModuleRegistry` (interface): The registry of the frontend modules: `register(module)`, `modules()`, `routes(access?)`, `menu(access?)`, `creates(access?)`, `searches(access?)`, `routeAt(path)` and `matchRoute(path)`. With an access, only what the caller may see is returned. A registration that is invalid or clashes throws `RegistryError` and leaves the registry unchanged.
- `RecordSearch` (type): Looks for records by what the user typed; it must stop when `signal` aborts (the user typed on).
- `RouteDefinition` (interface): A route a module contributes. `component` is whatever the shell renders (a React component, a lazy loader); the registry never calls it.
- `RouteMatch` (interface): A route and the parameters its path took from the requested path.
- `SearchDefinition` (interface): A search a module contributes to the "Go to" palette, so a record (a company, an invoice) is found by name from anywhere.
- `SearchResult` (interface): A record a search found: where it opens and how it is shown.
- `createTenantContext` (function): Creates the tenant context: `get()`, `set(id)` and `subscribe(listener)`.
- `TenantContext` (interface): The tenant a session works in: a small observable value, shaped for React's `useSyncExternalStore` (`subscribe` and `get`) without depending on React.

### `@eolent/core/react`

- `AccessProvider` (function): Provides the caller's access; `null` means "not loaded yet or signed out", in which case every test answers no.
- `TenantProvider` (function): Provides the tenant context to `useTenantId`.
- `useAccess` (function): The caller's access, or null while there is none.
- `usePermission` (function): Whether the caller holds the permission (exact match); false while there is no access.
- `useFeature` (function): The effective value of a feature, or undefined when it is unknown or there is no access.
- `useTenantId` (function): The current tenant id; re-renders when it changes.
- `Allowed` (function): Renders the children only when the caller meets the requirement; otherwise the fallback (nothing by default). Without any requirement it renders the fallback, never the children.
- `AuthProvider` (function): Provides the sign-in session to `useAuthSession` and `useAuthUser`.
- `useAuthSession` (function): The session itself, for `signIn`, `signOut` and the API client's `getToken`.
- `useAuthUser` (function): The signed-in user, or undefined; re-renders when the session changes.
- `MissingProviderError` (class): Thrown by the hooks when no provider is above them, a wiring mistake that must not look like "no permission".

### `@eolent/core/oidc`

- `createOidcSession` (function): An `AuthSession` over oidc-client-ts: authorization code flow with PKCE, tokens kept in the browser's sessionStorage (so script running in the page can read them: keep the application free of injected script), silent renewal by the library when the options allow it (see `silentRedirectUri`). No oidc-client-ts type is part of the interface the application sees.
- `OidcManager` (interface): The part of oidc-client-ts's `UserManager` that the session uses; a test supplies a fake.
- `OidcUser` (interface): The user of an OIDC session as the library gives it: `access_token`, `expired?`, `state?` and a `profile` with `sub`, `name?` and `email?`, which the session maps to an `AuthUser`.
- `OidcSessionOptions` (interface): The options of `createOidcSession`: `authority`, `clientId`, `redirectUri`, `postLogoutRedirectUri?`, `silentRedirectUri?`, `scope?` (default `openid profile`) and, for a test, a fake `manager`.

### `@eolent/core/password`

- `createPasswordSession` (function): The sign-in of a host that issues its own tokens: `createPasswordSession<Credentials>({ login, storage?, storageKey?, now? })` returns an `AuthSession` with `logIn(credentials)`. See the section above for what it keeps, when it ends and the warning about where the token lives.
- `jwtExpiry` (function): The expiry of a JWT (its `exp` claim) in milliseconds since the epoch, or `undefined` when the token is not a JWT, has no `exp`, or cannot be read.
- `PasswordLogin` (interface): What the application's login call returns: `token`, `user` (an `AuthUser`) and optionally `expiresAt` (milliseconds since the epoch).
- `PasswordSession` (interface): An `AuthSession` that also signs in: `logIn(credentials)`.
- `PasswordSessionOptions` (interface): The options of `createPasswordSession`: `login` (the application's call to its host), `storage?` (default `sessionStorage`), `storageKey?` (default `eolent.password-session`) and `now?` (the clock, for tests).

### `@eolent/core/proxy`

- `createProxySession` (function): The sign-in of an application behind a same-origin proxy that signs people in and adds the bearer token to the requests it passes on (an auth gateway or a company's own proxy): `createProxySession({ loginUrl, logoutUrl?, returnParameter?, loopGuardMs?, loopGuardRedirects?, navigate?, storage?, now?, location? })`. It never has a token and never reads the proxy's cookie; create the API client with `credentials: "include"` and an `onUnauthorized` that calls `invalidate`, which ends the session and sends the browser to `loginUrl` with `returnTo` (a path of this origin), unless it has already done so `loopGuardRedirects` (3) times within `loopGuardMs` (30 s): then the application shows its own sign-in, whose `signIn` always goes. `signOut` goes to `logoutUrl` when given.
- `ProxySession` (interface): A proxy session with `setUser(user)`, for what the application learnt about the person (it decides nothing).
- `ProxySessionOptions` (interface): The options of `createProxySession` (see above).
- `unknownProxyUser` (variable): The user of a proxy session until `setUser`: `{ subject: "" }`, signed in with no name known.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
