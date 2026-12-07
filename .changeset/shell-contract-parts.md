---
"@eolent/shell": minor
---

The shell draws only with the parts of the `@eolent/ui` contract (DS1c-2 of `docs/plans/design-system-seam.md`): the header, the menu, the main area, the person's menu, the "Go to" palette, the pickers' lists, the toasts, the form footer and the alerts of a problem, so an application that swaps `@eolent/ui` for its own implementation gets an on-brand shell. Nothing looks different with the default kit. `RecordLink` takes `variant` and `size` (it is the contract's `Link`), so a screen can make the name in a row look like a ghost button without a class; `className` still works for an application's own code. A class attribute or a styling import in `packages/shell/src` now fails the lint.
