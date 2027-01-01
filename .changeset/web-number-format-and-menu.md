---
"@eolent/shell": minor
"@eolent/web": minor
---

A definition says how a number is written: `scale` on a decimal field (879 reads 879.00, in the list and on the record's page) and `"grouping": false` on an `int` or `long` field that people use as a number (an order number reads 1238, not 1,238). `FieldSpec` takes `grouping`. `"menu": false` on an entity leaves it out of the menu; its page stays.
