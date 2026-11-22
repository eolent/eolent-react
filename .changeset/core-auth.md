---
"@eolent/core": minor
---

Sign-in: the `AuthSession` interface (token for the API client, user, sign-in, sign-out), `createStaticAuthSession` for tests and the sample's test tokens, the `@eolent/core/oidc` entry point (`createOidcSession`: authorization code with PKCE over oidc-client-ts, an optional peer dependency; silent renewal needs `silentRedirectUri` or the `offline_access` scope), and `AuthProvider`, `useAuthSession()` and `useAuthUser()` in `@eolent/core/react`.
