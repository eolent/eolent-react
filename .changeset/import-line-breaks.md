---
"@eolent/shell": patch
---

Import from Excel: a line break within a cell is read as one line feed. A workbook saved by Excel for Mac holds it as CR LF, and the carriage return was stored with the text.
