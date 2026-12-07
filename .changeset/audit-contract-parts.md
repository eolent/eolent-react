---
"@eolent/audit": patch
---

The audit screens draw only with the parts of the `@eolent/ui` contract (DS1f of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand audit screens. Nothing looks different with the default kit. One change in the markup: the open entry is now a `<section>` named by its heading (a region for assistive technology), where it was a plain `<div>`, as in the identity and tenants screens. A class attribute or a styling import in `packages/audit/src` now fails the lint.
