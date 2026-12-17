---
"@eolent/web": patch
---

The generated detail of an entity with `"attachments": true` that cannot be removed defines `t` (`const t = useT();`), which the title of its files part uses; before, the line was written only for an entity with a remove action, so the screen did not compile. Found by a proof run of files on a record.
