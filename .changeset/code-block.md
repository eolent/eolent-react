---
"@eolent/ui": minor
---

`CodeBlock` (C1 of `docs/plans/code-block.md`): a long text shown as a read-only preview with a button that opens the whole text in a wide dialog (edited there when the screen passes `onChange`) and a button that copies it. `Dialog` takes `wide` for it. A bug fix: a `Textarea` with `mono` had a fixed height (`h-24`), so `rows` had no effect and a screen could not make it taller; it now has a minimum height of the same size, so a box without `rows` looks as before and one with `rows` is as tall as asked.
