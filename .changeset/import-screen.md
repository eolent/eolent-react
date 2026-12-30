---
"@eolent/shell": minor
"@eolent/web": minor
"@eolent/audit": minor
"@eolent/api-client": minor
---

Import from Excel (hub `spec/import.md`). `ListPage` takes `importRows` (an `ImportDescription`) and then offers _Import from Excel_: a template, a check that writes nothing, every error with the sheet's row and column, and a create on a second button. `ImportSettingsProvider` sets the limit of rows (5,000 unless set). The reader, `read-excel-file`, is a new dependency of `@eolent/shell` and is loaded only when a person imports. `eolent-web screens` writes the description and its tests for an entity whose definition says `import` (and `importKey`). The audit screens show the `count` of an import. The API description and types follow the backend's. The texts in languages other than English are machine drafts.
