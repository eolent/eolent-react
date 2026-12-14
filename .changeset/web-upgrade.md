---
"@eolent/web": minor
---

`eolent-web upgrade` (list page plan L1g) moves the `@eolent/*` pins and brings the template of the new version into a web project. Files the project never edited are replaced and new ones are written. Edited files and files the new template removed are listed, the edited ones with the template's change as a diff, and exit code 3 says some were left. The old template is rendered by the old `@eolent/web` through npm. `add` now records its parameters in `eolent-web.json`, so a later upgrade needs no options. The npm call never goes through a shell (on Windows npm's `npm-cli.js` runs under the same Node), every value read from `eolent-web.json` or the pins is checked first, and `--api-url` (of `add` too) takes a host, a port and a path only.
