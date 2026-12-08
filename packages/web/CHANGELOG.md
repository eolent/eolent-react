# @eolent/web

## 0.2.0-alpha.6

### Minor Changes

- The generated typed client of an application also has `SortableProperties` (`src/generated/sortable.ts`, from `x-eolent-sortable`), so the `sort` option of a list call is typed from the host's description. Run `npm run api:generate` to get the file.

### Patch Changes

- The web project template imports `@eolent/ui/styles.css` (new in `@eolent/ui` 0.2.0-alpha.6) instead of the Tailwind import, the theme import and the `@source` line for the kit. A web project made before keeps working with its own three lines; to take the new one, replace them with `@import "@eolent/ui/styles.css";`. Nothing changes on screen.

## 0.2.0-alpha.5

### Minor Changes

- First release. The backend-neutral web project tooling of Eolent, run through `npx @eolent/web` (its command `eolent-web`): `add` writes a web project (Vite, React and the `@eolent/*` kit, with OIDC or password sign-in), `screens` writes the screens of an entity from its definition file (list, create form, detail, texts and tests), and `sync` regenerates the typed client from the host's OpenAPI description. The Kotlin command line (eolent-kotlin 0.2.0-alpha.5) calls it for `web add`, `web sync` and `--ui`. Needs Node.js 22.18 or newer.
