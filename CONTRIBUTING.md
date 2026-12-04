# Contributing to eolent-react

This repository follows the contribution rules of the hub: [CONTRIBUTING.md in eolent/eolent](https://github.com/eolent/eolent/blob/main/CONTRIBUTING.md). The points that matter here:

1. Keep pull requests small and focused on one plan item.
2. Sign off every commit with `git commit -s`. The DCO check in CI rejects commits without a `Signed-off-by` line ([ADR 0002](https://github.com/eolent/eolent/blob/main/docs/adr/0002-developer-certificate-of-origin.md)).
3. Run `pnpm check` before opening a pull request. Formatting is Prettier (`.prettierrc.json`, `pnpm format`) and linting is ESLint with the type-checked TypeScript and React rules (`eslint.config.js`); a warning fails the lint like an error. `pnpm install` installs a pre-commit hook that formats and lints the staged files (`SKIP_SIMPLE_GIT_HOOKS=1` skips it once).
4. A change to a published package needs a changeset: run `pnpm changeset` and describe the change.
5. Adding a runtime dependency: check its licence against [ADR 0005](https://github.com/eolent/eolent/blob/main/docs/adr/0005-technology-choices-and-dependency-policy.md) and add a row to the ADR's table in the hub. CI runs a licence scan (`pnpm scan:licences`) against `allowed-licenses.json` on every pull request.
6. Never commit secrets, credentials or personal data.

By contributing, you agree that your contributions are licensed under the Apache License 2.0.
