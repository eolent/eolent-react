---
"@eolent/web": minor
"@eolent/shell": minor
"@eolent/ui": patch
---

A generated list page (`eolent entity add --ui`) is a `DataGrid` with a "Created" column: it sorts and filters by what the backend's list declares and keeps the choice in the address. The web template's `scripts/generate-api.mjs` also writes `src/generated/lists.ts`; a project written earlier takes the new script before it generates new screens. `@eolent/shell` gains `declaredColumns`, `useGridLabels` and the `shell.grid.*` texts. `DataGrid` calls a column's `cell` function instead of rendering it as a component, so columns built on every render no longer remount their cells.
