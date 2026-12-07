---
"@eolent/audit": patch
---

The audit screens draw only with the parts of the `@eolent/ui` contract (DS1f of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand audit screens. Nothing looks or behaves differently with the default kit. A class attribute or a styling import in `packages/audit/src` now fails the lint.
