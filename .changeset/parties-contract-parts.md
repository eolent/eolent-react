---
"@eolent/parties": patch
---

The companies, people, memberships and relationship-names screens draw only with the parts of the `@eolent/ui` contract (DS1g of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand parties screens. Nothing looks or behaves differently with the default kit. A class attribute or a styling import in `packages/parties/src` now fails the lint.
