# eolent-react

The frontend kit of [Eolent](https://github.com/eolent/eolent), an open-source framework for multi-tenant business applications: a pnpm monorepo of `@eolent/*` npm packages. The kit works against any backend that follows the [specification](https://github.com/eolent/eolent/tree/main/spec) in the hub repository, and both of Eolent's backends generate a web project on it: .NET with [`eolent-dotnet`](https://github.com/eolent/eolent-dotnet), the reference backend, and Java with [`eolent-kotlin`](https://github.com/eolent/eolent-kotlin) (Kotlin and Spring Boot). By [Eolentis Labs](https://www.eolentislabs.com).

> **Status: alpha (`0.1.0-alpha.N`).** While there is no stable release, every alpha is published under npm's `latest` tag, so a plain install gets the newest alpha. Once a stable version exists, `latest` stays on it and the prereleases go to `next`. Anything may change in any release; breaking changes are recorded in the backend repository's [changelog and stability page](https://github.com/eolent/eolent-dotnet/blob/main/docs/stability.md), which also lists the known limitations of this alpha. There has been no outside security review.

## The packages

| Package                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | What it is                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@eolent/api-client`](https://github.com/eolent/eolent-react/tree/main/packages/api-client)                                                                                                                                                                                                                                                                                                                                                                                                       | A small typed `fetch` client over the types generated from a backend's OpenAPI description. No runtime dependency                                                                                                                                                                                                       |
| [`@eolent/core`](https://github.com/eolent/eolent-react/tree/main/packages/core)                                                                                                                                                                                                                                                                                                                                                                                                                   | Module registry, access model, tenant context and the `AuthSession` interface, with React bindings, OIDC sign-in and a password-form sign-in for a host that issues its own tokens                                                                                                                                      |
| [`@eolent/ui`](https://github.com/eolent/eolent-react/tree/main/packages/ui)                                                                                                                                                                                                                                                                                                                                                                                                                       | Tailwind CSS theme tokens (light and dark) and the base components, in the style of shadcn/ui                                                                                                                                                                                                                           |
| [`@eolent/shell`](https://github.com/eolent/eolent-react/tree/main/packages/shell)                                                                                                                                                                                                                                                                                                                                                                                                                 | The admin layout, the menu built from the module registry, the route outlet with its access check, the error boundary that shows problem details, and the ICU message translator                                                                                                                                        |
| [`@eolent/identity`](https://github.com/eolent/eolent-react/tree/main/packages/identity), [`tenants`](https://github.com/eolent/eolent-react/tree/main/packages/tenants), [`audit`](https://github.com/eolent/eolent-react/tree/main/packages/audit), [`jobs`](https://github.com/eolent/eolent-react/tree/main/packages/jobs), [`settings`](https://github.com/eolent/eolent-react/tree/main/packages/settings), [`webhooks`](https://github.com/eolent/eolent-react/tree/main/packages/webhooks) | The platform screens: users and roles, the host operator's tenants, the audit log, the background jobs, the settings with secrets, the webhook subscriptions. The generated web project uses `identity` only when its host signs people in at an external identity provider, not for an application with its own tokens |
| [`@eolent/parties`](https://github.com/eolent/eolent-react/tree/main/packages/parties), [`invoicing`](https://github.com/eolent/eolent-react/tree/main/packages/invoicing)                                                                                                                                                                                                                                                                                                                         | The screens of the Parties and Invoicing modules                                                                                                                                                                                                                                                                        |

## Use it

The usual way is not to install the packages by hand: `eolent new <Name> --web` (or `eolent web add` in an existing application) generates a web project that depends on them and has screens for your entities. Follow getting started in the backend repository: [.NET](https://github.com/eolent/eolent-dotnet/blob/main/docs/getting-started.md) or [Java (Kotlin)](https://github.com/eolent/eolent-kotlin/blob/main/docs/getting-started.md).

To use the kit with another backend that follows the specification:

```bash
pnpm add @eolent/core @eolent/api-client @eolent/shell @eolent/ui
```

Each package's `README.md` documents its exports; the same text is what the `eolent` MCP server searches when an agent looks a name up. The kit needs React 19 and Tailwind CSS 4.

A company with its own design system can draw every screen with its own components, tokens and icons: `@eolent/ui` is a contract, and [Bring your own design system](docs/design-system.md) says how to implement it and swap it in.

## Work on it

You need Node.js 22.22.2 or newer (24.15 or newer on Node 24) and pnpm (the version is in `package.json`; `corepack enable` installs it).

```bash
pnpm install
pnpm check      # typecheck, lint, format check and tests
```

Warnings are not tolerated: TypeScript runs in `strict` mode with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`, and ESLint uses the strict type-checked rules. [AGENTS.md](https://github.com/eolent/eolent-react/blob/main/AGENTS.md) describes the layout and the rules for changing the repository.

The packages are built, checked, installed into an empty project and described by a software bill of materials on every version tag; see [docs/releasing.md](https://github.com/eolent/eolent-react/blob/main/docs/releasing.md).

## Contributing and feedback

Issues and pull requests are welcome; read [CONTRIBUTING.md](https://github.com/eolent/eolent-react/blob/main/CONTRIBUTING.md) first (contributions are signed off under the Developer Certificate of Origin). Report a security problem as [SECURITY.md](https://github.com/eolent/eolent-react/blob/main/SECURITY.md) says, not in a public issue.

## Licence

Apache-2.0, see [LICENSE](https://github.com/eolent/eolent-react/blob/main/LICENSE). What is free and what Eolentis Labs may offer commercially: [free-and-commercial](https://github.com/eolent/eolent/blob/main/docs/free-and-commercial.md).
