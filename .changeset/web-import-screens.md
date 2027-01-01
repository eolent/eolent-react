---
"@eolent/web": minor
---

`eolent-web import --definition <file>` puts _Import from Excel_ into screens written before the entity had an import. The command lines of the backends will call it from `import add` and `web sync`; until then run it yourself. A screen changed where the button goes is left, listed and reported with exit code 3.
