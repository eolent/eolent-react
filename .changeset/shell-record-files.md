---
"@eolent/shell": minor
---

`RecordFiles`: the files of a record as a related part of a `RecordSection`. It lists them with size, date and who added them, downloads one (the bytes come through the client's `download` because a link cannot carry the token), sends several one after the other with progress and _Cancel_, names a refused file and why, and removes one after a question. The chooser and _Remove_ show only when the page passes `upload` and `remove`. The save-the-file helper of the Excel export is now shared (`saveFile`).
