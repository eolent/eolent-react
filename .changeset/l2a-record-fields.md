---
"@eolent/shell": minor
"@eolent/ui": minor
---

The read side of a record (L2a of the record page plan). `FieldSpec` of `@eolent/shell/forms` is now a type that also describes how a record's field is read: `readOnly`, `formOnly`, `secret` with `setField`, `display` (`text`, `date`, `datetime`, `number`, `money`, `boolean`, `badge`, `code`, `link`, `record`), `tones`, and for `money` its `currencyField` or `currency` and for `record` its `recordBase` (a `money` field without its currency or a `record` field without its page no longer compiles). `RecordFields` shows a record with that description: a `DetailList` in the columns of the two-column form, values formatted in the user's culture, an empty value as a dash read as "Not set", a secret only as set or not set. `Fields` shows a `readOnly` field as text and makes a `secret` a password box, and validation skips a `readOnly` field. New `useDateTime` in `@eolent/shell`: date and time in the browser's time zone. New English and Czech texts `shell.record.*`. `Detail` of `@eolent/ui` takes `wide` to take the whole row of its `DetailList`; an implementation of the contract adds it.
