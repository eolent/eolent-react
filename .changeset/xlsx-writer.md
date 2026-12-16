---
"@eolent/shell": patch
---

The writer of Excel files that the export of a list will use (`src/xlsx.ts`, not exported yet): one sheet with a bold, frozen and filtered header, and typed cells (text, number, yes or no, date, moment). No dependency: the platform's `CompressionStream` compresses. A text is always text, so a value that looks like a formula never runs.
