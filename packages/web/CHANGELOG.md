# @eolent/web

## 0.2.0-alpha.6

### Minor Changes

- The generated typed client of an application also has `SortableProperties` (`src/generated/sortable.ts`, from `x-eolent-sortable`), so the `sort` option of a list call is typed from the host's description. Run `npm run api:generate` to get the file.
- The web project and the screens that `entity add --ui` writes use only the parts of the `@eolent/ui` contract (DS1i of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation is on-brand everywhere: the sign-in page is a `Page` in a `Standalone`, a list is a `Page` with its open record (`Section`) and create dialog as its `detail`, the forms hold their fields in a `Stack`, and the record link is a `RecordLink` with `variant` and `size`. The stylesheet of a new web project is `@import "@eolent/ui/styles.css"` and its own body colours, without the `@source` lines of the kit's packages. The sign-in page and the spinner have the `xl` padding (1.5rem) instead of 2rem; nothing else looks different. An existing project keeps its files; its `@source` lines can be removed once it uses this version of the kit.

### Patch Changes

- The web project template imports `@eolent/ui/styles.css` (new in `@eolent/ui` 0.2.0-alpha.6) instead of the Tailwind import, the theme import and the `@source` line for the kit. A web project made before keeps working with its own three lines; to take the new one, replace them with `@import "@eolent/ui/styles.css";`. Nothing changes on screen.
- The web project starts with a lock file (`package-lock.json`): the third-party packages pinned by registry address and sha512 hash, the @eolent packages at the project's version. Without it the first `npm install` resolved the tree itself, which npm 10.9.3 (the npm of Node.js 22.18) could not do (`Cannot read properties of null (reading 'edgesOut')`). The README names the host address the development server proxies to, instead of the .NET host's port for every backend.

## 0.2.0-alpha.5

### Minor Changes

- First release. The backend-neutral web project tooling of Eolent, run through `npx @eolent/web` (its command `eolent-web`): `add` writes a web project (Vite, React and the `@eolent/*` kit, with OIDC or password sign-in), `screens` writes the screens of an entity from its definition file (list, create form, detail, texts and tests), and `sync` regenerates the typed client from the host's OpenAPI description. The Kotlin command line (eolent-kotlin 0.2.0-alpha.5) calls it for `web add`, `web sync` and `--ui`. Needs Node.js 22.18 or newer.
