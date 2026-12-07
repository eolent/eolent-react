---
"@eolent/ui": minor
---

New parts for the identity screens (DS1d of `docs/plans/design-system-seam.md`): `Choice` (the browser's plain checkbox with its label, an optional quiet `detail` and a `level` to indent it under the choice it belongs to), `Fieldset` (a framed group of controls named by its `legend`), a `maxWidth` prop of `Input` and `Select` on the new `ControlWidth` scale (`xs`, `sm`, `md`, `lg`: how wide a filter of a toolbar may be at most), and `as` of `Stack` (`ul` or `ol`, for a list). **Breaking for a caller that passed a `ref` to `Stack`:** `Stack` takes the props every element has (`HTMLAttributes<HTMLElement>`) instead of those of `<div>`, because its element may now be a list, so it no longer takes a `ref` (no screen of the kit passed one); wrap the content in an element of your own to hold a ref. Nothing looks different with the default kit.
