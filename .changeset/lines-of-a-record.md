---
"@eolent/shell": minor
"@eolent/ui": minor
---

The lines of a record, saved together with it. `RecordSection` takes `lines`: they are shown under the fields with the amounts and totals the server computed, and edited in the record's form (`update.save` gets the whole set when a line was added, changed or removed). `LinesTable` with `useLines` is the editor for a form of your own, such as the form of a new record: keyboard from cell to cell, errors at their line and field, and totals from the preview while the person types; nothing is computed in the browser.

`@eolent/ui` adds `FieldLabelsHidden` (the labels of the fields inside it are read out and not shown, for the cells of a table). A kit that replaces `@eolent/ui` adds this part.
