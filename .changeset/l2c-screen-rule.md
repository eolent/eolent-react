---
"@eolent/web": minor
---

The screen rule of the record page plan (L2c, decision 8). A web project's `npm test` now first runs `scripts/check-screens.mjs`, which refuses in `src/` a plain description list or table (`dl`, `dt`, `dd`, `table`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td`), which the kit does not style, as well as a `className`, `class` or `style` attribute and a styling import. `eolent-web upgrade` brings the script in; when the project still has such screens it writes the check with `--report` (it lists them and passes), lists the screens to move and exits 3. In this repository the same elements fail the lint of every screen package and application.
