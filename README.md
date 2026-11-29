# eolent-react

The frontend kit of [Eolent](https://github.com/eolent/eolent), an open-source modular application framework: a pnpm monorepo of `@eolent/*` npm packages. The kit works against any backend that follows the specification in the hub repository, because it reads the OpenAPI description and the module manifest.

> **Status:** pre-alpha, not published. Nine packages are built, checked and packed on every pull request: `@eolent/api-client`, `core`, `ui`, `shell` (the base), `identity`, `tenants` and `audit` (the platform screens: users and roles, tenants, the audit log; a generated web project uses `identity` only when its host signs in at an external identity provider, not for an application with its own tokens) and `parties` and `invoicing` (the screens of the Parties and Invoicing modules).

## Work on it

You need Node.js 22.18 or newer and pnpm (the version is in `package.json`, `corepack enable` installs it).

```bash
pnpm install
pnpm check      # typecheck, lint, format check and tests
```

Warnings are not tolerated: TypeScript runs in `strict` mode with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`, and ESLint uses the strict type-checked rules.

## Layout

See [AGENTS.md](AGENTS.md).

## Using the kit before it is published

The packages are not on npm yet, so a project that depends on them (the web project that `eolent new --web` generates) installs them from tarballs that you build here:

```bash
pnpm install
pnpm check:packages      # one tarball per package in ./artifacts
```

You then point every `@eolent/*` dependency of the web project at its tarball. The whole recipe, with the script that does it, is in part 5 of the tutorial (`docs/tutorial-ticket-tracker.md`, section "The kit, before it is published") of the `eolent-dotnet` repository. That repository is private until the first alpha is published, so you need read access to it to follow the link: https://github.com/eolent/eolent-dotnet/blob/main/docs/tutorial-ticket-tracker.md.

## Releasing

The packages are built, checked, installed into an empty project and described by a software bill of materials on every version tag; publishing is guarded and off. See [docs/releasing.md](docs/releasing.md).

## Licence

Apache-2.0, see [LICENSE](LICENSE). Contributions are signed off under the Developer Certificate of Origin ([CONTRIBUTING.md](CONTRIBUTING.md)).
