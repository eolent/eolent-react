---
"@eolent/ui": minor
"@eolent/identity": minor
---

A select filter of a `DataGrid` column can word its empty first option itself: `filter: { kind: "select", options, anyLabel }` (default: the grid's `labels.any`). The users list uses it for the "Awaiting a move" filter, which now reads "Any" (Czech "Jakékoli") instead of "Any state".
