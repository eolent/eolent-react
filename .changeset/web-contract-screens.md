---
"@eolent/web": minor
---

The web project and the screens that `entity add --ui` writes use only the parts of the `@eolent/ui` contract (DS1i of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation is on-brand everywhere: the sign-in page is a `Page` in a `Standalone`, a list is a `Page` with its open record (`Section`) and create dialog as its `detail`, the forms hold their fields in a `Stack`, and the record link is a `RecordLink` with `variant` and `size`. The stylesheet of a new web project is `@import "@eolent/ui/styles.css"` and its own body colours, without the `@source` lines of the kit's packages. The sign-in page and the spinner have the `xl` padding (1.5rem) instead of 2rem; nothing else looks different. An existing project keeps its files; its `@source` lines can be removed once it uses this version of the kit.
