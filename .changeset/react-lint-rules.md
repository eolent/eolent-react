---
"@eolent/core": patch
"@eolent/shell": patch
"@eolent/identity": patch
"@eolent/tenants": patch
"@eolent/audit": patch
---

Internal: the React lint rules are on. Context is read with `use` and provided with `<Context value>`. `ErrorBoundary` clears an error on a new `resetKey` before it renders, not in a second render after it. The public API is unchanged.
