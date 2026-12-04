# @eolent/web

## 0.2.0-alpha.5

### Minor Changes

- First release. The backend-neutral web project tooling of Eolent, run through `npx @eolent/web` (its command `eolent-web`): `add` writes a web project (Vite, React and the `@eolent/*` kit, with OIDC or password sign-in), `screens` writes the screens of an entity from its definition file (list, create form, detail, texts and tests), and `sync` regenerates the typed client from the host's OpenAPI description. The Kotlin command line (eolent-kotlin 0.2.0-alpha.5) calls it for `web add`, `web sync` and `--ui`. Needs Node.js 22.18 or newer.
