---
"@eolent/core": minor
---

React bindings in the `@eolent/core/react` entry point: `AccessProvider`, `usePermission()`, `useFeature()`, `useAccess()`, `TenantProvider`, `useTenantId()` and `Allowed`. React is an optional peer dependency, needed only by that entry point.

`TenantContext` members are now readonly function-typed properties instead of methods, so they can be passed to `useSyncExternalStore` without binding; an implementation written with method syntax still satisfies the interface.
