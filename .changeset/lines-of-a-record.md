---
"@eolent/shell": minor
"@eolent/ui": minor
---

The lines of a record, saved together with it. `RecordSection` takes `lines`: they are shown under the fields with the amounts and totals the server computed, and edited in the record's form (`update.save` gets the whole set when a line was added, changed or removed). `LinesTable` with `useLines` is the editor for a form of your own, such as the form of a new record: keyboard from cell to cell, errors at their line and field, and totals from the preview while the person types; nothing is computed in the browser.

`@eolent/ui` adds `FieldLabelsHidden` (the labels of the fields inside it are read out and not shown, for the cells of a table). A kit that replaces `@eolent/ui` adds this part.

Columns of numbers line up on the end: `TableHead` takes `numeric`, like `TableCell` (a kit that replaces `@eolent/ui` takes it too). A field shown as a `number` takes `decimals`, the least decimal places written; generated screens ask for two on the computed amounts and totals. The keys of the editor are Ctrl+Shift+Backspace (remove a line; no text field uses it) and Ctrl+Enter or Cmd+Enter (save), named as the keyboard of the system names them and not shown on a narrow screen.

The list's column of a total is aligned to the end and written like the record's page writes it (`GridColumn` takes `numeric`).
