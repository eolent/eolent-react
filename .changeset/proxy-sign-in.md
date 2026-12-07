---
"@eolent/core": minor
"@eolent/api-client": minor
---

Sign-in behind a same-origin proxy that signs people in and adds the bearer token (an auth gateway or a company's own proxy, hub ADR 0016): `createProxySession` of the new entry point `@eolent/core/proxy` never has a token and never reads the proxy's cookie. "Sign in" sends the browser to the proxy's login page with the path to come back to, a refusal (`invalidate`, from the client's `onUnauthorized`) sends it there again (a loop guard stops after three such redirects within 30 seconds), and "sign out" goes to the logout page. The API client takes `credentials` (`include` behind such a proxy). The sample application runs in proxy mode with `VITE_EOLENT_AUTH=proxy`, and the end-to-end tests drive it behind a small test proxy.
