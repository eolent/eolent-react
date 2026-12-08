# @eolent/web

## 0.2.0-alpha.6

### Minor Changes

- The generated typed client of an application also has `SortableProperties` (`src/generated/sortable.ts`, from `x-eolent-sortable`), so the `sort` option of a list call is typed from the host's description. Run `npm run api:generate` to get the file.

### Patch Changes

- `@eolent/ui` is now a contract with a default implementation (DS1a). New stylesheet entry point `@eolent/ui/styles.css`: it imports Tailwind CSS, the theme and the kit's own sources, so an application's stylesheet needs only `@import "@eolent/ui/styles.css";` in place of the Tailwind import, the theme import and the `@source` line for the kit. `@eolent/ui/theme.css` stays exported. The README now documents every export as the contract (props, roles, labels, keyboard, focus, what each variant means), the stylesheet entry point and the token variables (`--background`, `--foreground`, `--card`, `--muted`, `--primary`, `--secondary`, `--destructive`, `--success` with their `-foreground`, `--border`, `--input`, `--ring`, `--radius`). `DataGrid` is part of the contract: its behaviour tests now run as contract tests. The web project template imports `@eolent/ui/styles.css`. Nothing changes on screen.

`Dialog` no longer calls `onClose` for a close the caller causes by setting `open` to false, only for the user's own (Escape, a form with `method="dialog"`). So `ConfirmDialog` no longer calls `onCancel` after a confirmed action when the caller closes it; before, a cancel handler with a side effect (the shell's "Leave without saving?" forgot a pending create request) also ran after a confirm.

## 0.2.0-alpha.5

### Minor Changes

- First release. The backend-neutral web project tooling of Eolent, run through `npx @eolent/web` (its command `eolent-web`): `add` writes a web project (Vite, React and the `@eolent/*` kit, with OIDC or password sign-in), `screens` writes the screens of an entity from its definition file (list, create form, detail, texts and tests), and `sync` regenerates the typed client from the host's OpenAPI description. The Kotlin command line (eolent-kotlin 0.2.0-alpha.5) calls it for `web add`, `web sync` and `--ui`. Needs Node.js 22.18 or newer.
