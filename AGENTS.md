# AGENTS.md

Guidance for AI coding agents (and humans) working in this repository.

## What this repository is

The React and TypeScript frontend kit of Eolent. The specification, the conformance suite and the architecture decisions live in the hub, [eolent/eolent](https://github.com/eolent/eolent). When this code and the specification disagree, the specification wins, and the fix is a pull request in one of the two repositories, not a silent difference.

## Layout

```
package.json              root scripts and the pinned tools (private, never published)
pnpm-workspace.yaml       workspace: packages/*
tsconfig.base.json        shared strict compiler options; each package extends it
eslint.config.js          ESLint flat config, strict type-checked rules
vitest.config.ts          test runner: tests/ and packages/*/src/**/*.test.ts
allowed-licenses.json     licences ADR 0005 allows; used by the CI licence scan
scripts/                  repository scripts (the licence scan)
tests/                    repository-level tests (the layout test)
.changeset/               release notes and the lockstep version group
packages/<name>/          one package per folder; folder name = package name without the scope
```

Planned packages (ADR 0004, plan items R2 to R5): `@eolent/api-client`, `@eolent/core`, `@eolent/ui`, `@eolent/shell`. Package names are `@eolent/<name>`, lowercase, hyphen-separated. All packages share one version (lockstep, one changeset `fixed` group). The layout test in `tests/layout.test.ts` checks the names and the shared version.

## Rules

1. TypeScript strict. Do not weaken `tsconfig.base.json` or add `any`, `@ts-ignore` or eslint-disable comments to make a check pass; fix the code, or discuss a rule change in its own pull request.
2. Package versions are exact (`save-exact`), and `pnpm-lock.yaml` is committed. CI installs with `--frozen-lockfile`.
3. A new runtime dependency must be permissive (Apache-2.0, MIT, BSD or similar, ADR 0005). The `licences` check fails on a runtime dependency whose licence is not in `allowed-licenses.json`; do not add a licence there without a decision in the hub. Development tools are not scanned.
4. Third-party types stay out of a package's public API where a thin abstraction is practical (ADR 0005, rule 3).
5. A change to a published package needs a changeset (`pnpm changeset`).
6. Sign off every commit (`git commit -s`); the DCO check rejects unsigned commits.
7. Never commit secrets, credentials, tokens or personal data.
8. Keep pull requests small and tied to one plan item.

## Checks before proposing a change

```bash
pnpm install
pnpm check            # typecheck, lint, format check, tests
pnpm scan:licences    # runtime dependency licences
```

CI runs the same on every pull request (`check`, `licences`, and `DCO sign-off`).
