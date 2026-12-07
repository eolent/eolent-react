---
"@eolent/invoicing": patch
---

The invoicing screens draw only with the parts of the `@eolent/ui` contract (DS1h of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand invoicing screens. Two moves of the rounding table apply: the issue-date filters' label sits 2px closer to its field (row S1), and the entry row of a new invoice line stands in three equal columns (two rows) from 1024px wide instead of one row of six weighted columns from 1280px (rows B1 and C1). Nothing else looks or behaves differently with the default kit. A class attribute or a styling import in `packages/invoicing/src` now fails the lint.
