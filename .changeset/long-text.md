---
"@eolent/web": patch
"@eolent/shell": patch
---

A string field of long text in an entity definition (`"long": true`, the field type `text` of the command line) has a textarea, is no column of the list or of a section, and never names a row. A record's read view shows a text of several lines in its lines; that holds for every field with a textarea, so also for a string field longer than 200 characters in screens made earlier. A definition whose `display`, lookup `code` or lookup `name` is such a field is refused; an entity whose only text is long needs `display` (`id`, or its key), which the command lines write.
