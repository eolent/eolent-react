---
"@eolent/shell": minor
"@eolent/identity": minor
"@eolent/tenants": minor
"@eolent/audit": minor
---

`@eolent/ui` is now a peer dependency of the screen packages (`>=0.2.0-alpha.0 <0.3.0`, one Eolent minor) instead of a dependency, so an application swaps in its own implementation of the `@eolent/ui` contract with the package alias alone, without an `overrides` block, and gets one copy of the kit. An application that installs `@eolent/shell` must have `@eolent/ui` in its own dependencies (the web template and the samples already do). A company's implementation is versioned inside the Eolent minor it implements (`docs/design-system.md`).
