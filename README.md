# eolent-react

The frontend kit of [Eolent](https://github.com/eolent/eolent), an open-source modular application framework: a pnpm monorepo of `@eolent/*` npm packages. The kit works against any backend that follows the specification in the hub repository, because it reads the OpenAPI description and the module manifest.

> **Status:** bootstrap. The workspace, checks and CI exist; the packages are built in the order of the project plan (`@eolent/api-client`, `@eolent/core`, `@eolent/ui`, `@eolent/shell`).

## Work on it

You need Node.js 22.18 or newer and pnpm (the version is in `package.json`, `corepack enable` installs it).

```bash
pnpm install
pnpm check      # typecheck, lint, format check and tests
```

Warnings are not tolerated: TypeScript runs in `strict` mode with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`, and ESLint uses the strict type-checked rules.

## Layout

See [AGENTS.md](AGENTS.md).

## Releasing

The packages are built, checked, installed into an empty project and described by a software bill of materials on every version tag; publishing is guarded and off. See [docs/releasing.md](docs/releasing.md).

## Licence

Apache-2.0, see [LICENSE](LICENSE). Contributions are signed off under the Developer Certificate of Origin ([CONTRIBUTING.md](CONTRIBUTING.md)).
