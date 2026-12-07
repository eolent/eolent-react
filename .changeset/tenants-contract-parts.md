---
"@eolent/tenants": patch
---

The tenants screens draw only with the parts of the `@eolent/ui` contract (DS1e of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand tenants screens. Nothing looks or behaves differently with the default kit. A class attribute or a styling import in `packages/tenants/src` now fails the lint.
