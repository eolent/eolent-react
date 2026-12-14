---
"@eolent/web": patch
---

The generated web project's `Caddyfile` no longer compresses `/api/*`. Caddy changes the ETag of a response it compresses (`"…-gzip"`), and the host refused that tag when the browser sent it back in `If-Match` (412), so no record could be changed through the proxy. Projects generated earlier: replace `encode zstd gzip` with `@compress not path /api/*` and `encode @compress zstd gzip`.
