---
"@eolent/web": minor
---

`eolent-web upgrade` (list page plan L1g) moves the `@eolent/*` pins and brings the template of the new version into a web project. Files the project never edited are replaced and new ones are written. Edited files and files the new template removed are listed, the edited ones with the template's change as a diff, and exit code 3 says some were left. The old template is rendered by the old `@eolent/web` through npm. `add` now records its parameters in `eolent-web.json`, so a later upgrade needs no options.
