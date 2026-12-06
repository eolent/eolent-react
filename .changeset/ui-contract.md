---
"@eolent/ui": minor
"@eolent/web": patch
---

`@eolent/ui` is now a contract with a default implementation (DS1a). New stylesheet entry point `@eolent/ui/styles.css`: it imports Tailwind CSS, the theme and the kit's own sources, so an application's stylesheet needs only `@import "@eolent/ui/styles.css";` in place of the Tailwind import, the theme import and the `@source` line for the kit. `@eolent/ui/theme.css` stays exported. The README now documents every export as the contract (props, roles, labels, keyboard, focus, what each variant means), the stylesheet entry point and the token variables (`--background`, `--foreground`, `--card`, `--muted`, `--primary`, `--secondary`, `--destructive`, `--success` with their `-foreground`, `--border`, `--input`, `--ring`, `--radius`). The web project template imports `@eolent/ui/styles.css`. Nothing changes on screen.
