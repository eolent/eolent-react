---
"@eolent/web": minor
---

`eolent-web add --auth proxy` writes a web project for an application behind a same-origin proxy that signs people in and adds the bearer token (hub ADR 0016, the guide "Using your company's sign-in and permission services"): the sign-in is `createProxySession` of `@eolent/core/proxy`, the API clients send the browser's cookies and end the session on a refusal, which goes to the proxy's login page; the project keeps the identity module's screens and has no OIDC client. The proxy's login and logout pages are `VITE_LOGIN_URL` and `VITE_LOGOUT_URL` (`/login` and `/logout` by default), also as build arguments of its Dockerfile. The template's lock file keeps oidc-client-ts and what only it needs for `--auth oidc` alone.
