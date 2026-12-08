---
"@eolent/ui": minor
---

The contract tests are published as `@eolent/ui/contract` (`describeUiContract`, `definedVariables`, `colourTokens`, `tokenVariables` and their types), so a company's own implementation of `@eolent/ui` runs them from a test file of its own; that test file needs Vitest, `@testing-library/react`, `@testing-library/dom` and jsdom, which the implementation adds as development dependencies of its own. A contract test that counted the `<span>`s of a `ListboxOption` now checks behaviour only (no slot leaves an empty element), and a responsive value whose `base` is given as `undefined` keeps the part's default instead of losing it. The guide "Bring your own design system" (`docs/design-system.md` in the repository) walks through the contract, the alias with its override, the contract tests, what the shell needs (the theme switch, the phone layout) and pointing an agent at a design system's MCP server.
