---
"@eolent/api-client": minor
"@eolent/web": minor
---

Calls to outside services (hub ADR 0022). `@eolent/api-client`: the Eolent client sends requests only to the origin of its `baseUrl` and throws a `TypeError` before reading the token when a path would leave it; `createServiceClient` (with `ServiceError`) calls an outside service from the browser with its own credential, no cookies, its own origin only and a timeout. `@eolent/web`: the web image lists outside origins for the screens in `WEB_CONNECT_ORIGINS`, which `scripts/start-web.sh` checks (no wildcard, no path) before Caddy adds them to `connect-src`. The variable has effect once the deployment kit passes it to the web service (the `eolent-dotnet` and `eolent-kotlin` kits do so in a follow-up); until then set it in a compose override.
