---
"@eolent/web": minor
"@eolent/shell": minor
---

The detail that `eolent-web screens` writes is a `RecordSection` (record page plan, L2e): the record as text, _Edit_ in place, _Remove_ in the header, the sections of the children as related parts. It replaces the form that was always open and, for an entity without an update, the disabled form. References are `picker` fields, so one field description serves every form and the read view. Screens written earlier are not changed. The section of children that are only read no longer imports what it does not use, which failed the type check.

In `@eolent/shell`, the `title` of a `RelatedPart` is optional (leave it out when the content is a section of its own), and `labelField` works for a `text` field: the name of a referred record that has no page.
