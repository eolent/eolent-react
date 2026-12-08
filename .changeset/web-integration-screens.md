---
"@eolent/web": minor
"@eolent/api-client": minor
---

The web project registers the screens of the settings, jobs and webhooks platform modules (`@eolent/settings`, `@eolent/jobs`, `@eolent/webhooks`) after the application's own modules, like the identity, tenants and audit screens; each shows only for a person who holds its permission, so the jobs and webhooks screens stay hidden in a host without those modules. An additive change to the template: an application generated before it gets the screens by adding the three packages and the three `registerPlatformModule` lines and client providers. `openapi/platform.v1.json` of `@eolent/api-client` now holds the jobs, settings and webhooks operations too, so the check of a generated application compares them where the host has them.
