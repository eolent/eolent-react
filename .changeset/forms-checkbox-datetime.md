---
"@eolent/shell": minor
"@eolent/invoicing": minor
---

`Fields` has two more field types, `checkbox` (the value is the text `"true"` or `"false"`) and `datetime` (a `datetime-local` input). The helpers that turn typed text into JSON values are exported from `@eolent/shell/forms`: `numberOrNull`, `integerOrNull` (moved from `@eolent/invoicing`, which now imports them) and the new `booleanOrNull`. Generated screens (`eolent entity add --ui`) use them.
