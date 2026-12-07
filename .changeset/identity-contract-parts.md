---
"@eolent/identity": patch
---

The users and roles screens draw only with the parts of the `@eolent/ui` contract (DS1d of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand identity screens. Nothing looks or behaves differently with the default kit. A class attribute or a styling import in `packages/identity/src` now fails the lint.
