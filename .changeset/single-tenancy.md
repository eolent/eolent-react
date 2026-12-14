---
"@eolent/core": minor
"@eolent/shell": minor
"@eolent/tenants": patch
"@eolent/jobs": patch
"@eolent/settings": patch
"@eolent/webhooks": patch
---

One web build works against single-tenant and multi-tenant deployments (hub ADR 0017). `Access` has `tenancy` (`single` or `multi`, read from `GET /api/v1/me/access`; a missing or unknown value is `multi`, so older backends behave as before) and `isSingleTenant`, and a route, menu item, create entry or search can say `multiTenantOnly: true`: a `single` deployment never shows it. The host screens (tenants, host jobs, host settings, host webhooks) are marked, and the shell shows no tenant name in a single-tenant deployment.
