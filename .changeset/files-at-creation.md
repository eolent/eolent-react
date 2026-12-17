---
"@eolent/shell": minor
"@eolent/web": minor
---

Files while a record is created (hub decision FA4): `FilesToAdd` and `useFilesAtCreation` of the shell let a create form choose files that are sent once the record is saved, one after the other; a refused file leaves the record in place and a notice names the files to add again from its page. The generated create form of an entity with `"attachments": true` shows the chooser to a person who holds the entity's Update permission.
