# Plan: a company's own design system instead of the Eolent look (DS1)

Status: proposed. Makes the look of every Eolent screen replaceable by one package, so that a company with its own design system can build an Eolent application that is on-brand without forking the screens. Builds on R4 (the UI kit, `@eolent/ui`) and touches every screen package. Related: G1 (`docs/plans/data-grid.md`), which adds the grid to `@eolent/ui`.

## The case this serves

A company that builds internal applications usually has rules for them like these:

- **Its own component library**: buttons, inputs, dialogs and the like, meeting WCAG, often with an MCP server that an agent (Claude Code, Cursor) can ask about components and tokens.
- **Its own design tokens**, often in a build-time styling system (Panda CSS, vanilla-extract, Tailwind with its own preset) that emits them as CSS variables.
- **Its own icon set.**
- **Forbidden techniques**: no runtime CSS-in-JS such as styled-components (blocked in CI), no `!important` overrides of the design system's components.
- **Where the application runs**: sometimes a shared host application (often Next.js) with one sign-in and one navigation for all internal tools, sometimes a standalone application behind the VPN.

Today an Eolent application meets none of the first four without rewriting the screens.

## Where things stand

- `@eolent/ui` holds the components (`Button`, `Input`, `Label`, `Card`, `Badge`, `Alert`, `Skeleton`, `Spinner`, the `Table` parts, `EmptyState`, `Textarea`, `Select`, `FormField`, `Tabs`, `Dialog`, `ConfirmDialog`, `LoadMore`) and `theme.css`, the tokens as CSS variables mapped to Tailwind colours. The components are Tailwind 4 classes with `class-variance-authority`, in the style of shadcn/ui, and `theme.css` says "change the variables, not the components, to rebrand".
- **The screens style themselves too.** Outside `packages/ui`, Tailwind classes are written straight on elements: about 320 `className=` uses in shell (49), identity (40), tenants (24), audit (27), parties (61), invoicing (85), the web package and its template (9) and the samples (22). They are mostly layout (flex, grid, gap, padding, widths, breakpoints), text size and colour, and a few borders.
- An application loads the look with `@import "tailwindcss"; @import "@eolent/ui/theme.css";` and a `@source` line so Tailwind finds the classes in the kit's sources.
- There is no icon library: the few icons are inline SVG.

So replacing `@eolent/ui` alone changes the components but not the page: layout, spacing and text still come from Tailwind and the Eolent tokens. An application of such a company would ship Tailwind and its own styling system side by side and would be only partly on-brand.

## Decisions (made here, change by editing this file)

1. **`@eolent/ui` becomes a contract, and the current kit is its default implementation.** The contract is the list of exports with their typed props and their behaviour (keyboard, focus, `aria-*`, what a variant means), written down in the package's README and checked by tests that any implementation can run. The contract also has **one stylesheet entry point**, `@eolent/ui/styles.css`, and **the names of the token variables** (`--background`, `--foreground`, `--card`, `--muted`, `--primary`, `--secondary`, `--destructive`, `--success`, each with its `-foreground` where it has one, `--border`, `--input`, `--ring`, `--radius`): an application's stylesheet only imports `@eolent/ui/styles.css`, and its own CSS may use those variables. The default kit's `styles.css` imports Tailwind and `theme.css` and has the `@source` line for the kit's sources, all relative to the package, so the application names neither Tailwind nor the kit's folders; `theme.css` stays exported for applications that import it today. An implementation must ship `styles.css` with the same variables defined (for example mapped to its own tokens) and whatever its components need. Once the screen pull requests of DS1c to DS1i are merged, screens depend on the contract only.
2. **Screens use no styling classes of their own.** Everything a screen needs from the look goes through the contract. The missing parts are added to it:
   - layout: `Page` (title, actions, body), `Stack` (vertical or horizontal, gap from a small scale), `Columns` (columns by breakpoint; not `Grid`, which would be confused with the data grid of G1), `Toolbar`, `Section`, `Inline`;
   - text: `Text` (size, weight, tone: default, muted, destructive) and `Heading`;
   - icons: `Icon` with a name of the exported type `IconName`, so an implementation maps the names to its own icon set. The list is closed: DS1b writes it from the icons the screens draw today (expected: `add`, `edit`, `delete`, `search`, `close`, `menu`, `chevron-left`, `chevron-right`, `chevron-down`, `check`, `warning`, `info`, `user`, `sign-out`, `sun`, `moon`), and adding a name is a change of the contract with a changeset, so every implementation learns of it.
     A `className` prop stays on every part for an application's own code, but the kit's screens do not use it.
3. **A CI check keeps it that way.** A lint rule fails on a `className` (or `class`) attribute in `packages/*/src` outside `packages/ui`, in `packages/web/template/src` and in `apps/*/src`, and on an import of Tailwind, `tailwind-merge` or `class-variance-authority` there. A repository test checks the stylesheets of the same folders: the only allowed reference to the look is `@import "@eolent/ui/styles.css"`, and `@import "tailwindcss"`, `@source`, `@apply`, `@theme` and `!important` fail. Tests are exempt.
4. **A company's implementation is its own package, swapped in by the package manager.** A company publishes, say, `@example/eolent-ui`, built on its own components, tokens and icons, and an application uses it with an alias: `"@eolent/ui": "npm:@example/eolent-ui@<version>"` (pnpm and npm both support it). No screen changes and nothing is forked. The implementation runs the contract tests of decision 1.
5. **The kit has no dependency on a company's design system.** A company's package lives in its own repository and registry; this repository only gains the contract, its tests and a short guide "Bring your own design system".
6. **Styling of the default kit does not change, except for the listed rounding moves.** Tailwind 4 and `theme.css` stay the default; the layout and text parts are written with the same tokens, so an application that does not swap the kit looks the same as today apart from the moves in the rounding table of DS1b, each of which is a small, reviewed change of a spacing or a size. The parts' scales are taken from what the screens use: DS1b counts the spacing steps, the breakpoints and the text sizes in the current classes, and the `Stack` gap scale, the `Columns` breakpoints and the `Text` sizes are those values (Tailwind's own steps, so a part renders the same class the screen wrote). A value that is not on the scale is moved to a step by the rounding table of DS1b, which is the only source for such moves; a screen pull request cites the table rows it applies and adds none of its own. The check is a screenshot comparison (decision 7).
7. **Screenshots prove that nothing moved.** Before DS1c, a Playwright test of both samples (`apps/sample` and `apps/erp-sample`) takes a screenshot of each page in four states: the list, a record open, the create dialog, a validation error; in light and dark, at a wide and a phone width. The screenshots are committed; each screen pull request must pass `toHaveScreenshot` against them, and a difference is either fixed or, if it is one of the listed moves, accepted by updating the screenshot in the same pull request with the before and after images shown in its description for review. States the samples cannot reach (an empty list, a refused change) keep the component tests and are named in the pull request.
8. **No styled-components, no runtime CSS-in-JS and no `!important` in the kit**, so the kit fits a company that forbids them.
9. **The grid of G1 joins the contract when it lands.** G1 builds on TanStack Table, which is headless, so the grid's logic (sorting, filters, columns, keyboard) stays in the kit and only its rendering parts are in the contract. If G1 merges before DS1a, DS1a includes those parts; if it merges after DS1a, G1's own pull request adds them to the README and the contract tests.

## Steps

**DS1a, the contract.** If G1 is merged by then, its grid's rendering parts are in this step too (decision 9). The README of `@eolent/ui` lists every export, its props and its behaviour, the stylesheet entry point and the token variables; `styles.css` is added (Tailwind, `theme.css` and the `@source` line, relative to the package) and the samples and the template import it instead of the three lines they have now; the contract tests are moved into a module that takes an implementation as a parameter (render each part, check the roles, the labels, the keyboard and the focus) and the default kit runs them. The module also has the stylesheet test: it compiles the implementation's `styles.css` (for the default kit with Tailwind itself, as `theme.test.ts` does today) and fails when a token variable of decision 1 is not defined, in light or in dark. A changeset; no visible change.

**DS1b, the new parts.** The count of the current spacing steps, breakpoints, text sizes and icons (decisions 2 and 6) is written into the pull request, then `Page`, `Stack`, `Columns`, `Toolbar`, `Section`, `Inline`, `Text`, `Heading` and `Icon` (inline SVG for the names of decision 2) in `@eolent/ui`, with contract tests and a README bullet for each (`tests/readme-coverage.test.ts`). The same pull request fixes the rounding rule once for all screen pull requests: a value not on the scale goes to the nearest step, a tie goes to the smaller step, and the table of every such value with its new step is part of the pull request, so DS1c to DS1h apply it instead of choosing their own. A value the table missed is added to the table by its own small pull request first.

**DS1b-2, the screenshots.** Today `apps/sample` shows the shell and `apps/erp-sample` the shell, parties and invoicing; identity, tenants and audit are in neither. This step first registers `identityModule()`, `tenantsModule()` and `auditModule()` in `apps/erp-sample` (its backend serves the platform modules), so every screen package that DS1c to DS1h convert is reached by a sample. Then the screenshot test of decision 7, run on the current screens, with its images committed. The web template's screens (DS1i) are covered by the web project job's browser proof, which gains the same screenshots in DS1i before its classes are replaced.

**DS1c to DS1h, the screens, one package per pull request.** Shell, identity, tenants, audit, parties, invoicing: every `className` is replaced by a part of the contract. Each pull request proves that nothing moved: the browser tests pass and the screenshots match (decision 7).

**DS1i, the web template and the samples.** The same for `packages/web/template` and `apps/*`, then the lint rule and the stylesheet test of decision 3 are switched on, so a new class or a Tailwind stylesheet outside `packages/ui` fails CI.

**DS1j, the guide and the proof.** A guide "Bring your own design system" in this repository: the contract, the alias, the contract tests, what an implementation must do for the shell (the theme switch, the phone layout), and how to point an agent at the company's design-system MCP server (`.mcp.json` in the application's repository). The proof is a second implementation in this repository's tests only, deliberately plain (unstyled HTML parts with their own CSS file), that passes the contract tests and runs the sample's behaviour browser tests (sign-in, lists, a record open, create, validation, Czech, dark mode), so the swap is shown to work without any company's packages. The screenshot assertions of decision 7 are excluded for it, because they hold the default look and a different look must not match them; the proof is that the same behaviour tests pass with a different look. It is never published and is not a supported package: it lives under `tests/`, has no `package.json` of its own and is not in the changeset group.

**A company's package, in the company's own repositories (not this plan's pull requests).** Its implementation of the contract on its own components, tokens and icons; the contract tests pass; an application built from the Eolent template with the alias. Until DS1i is done, a company can get its colours, radius and fonts at once by pointing the variables of `theme.css` at its own token variables; the layout stays Eolent's until then.

## What this does not do

- A theme editor or theming at run time beyond light and dark.
- An implementation of any company's design system in this repository.
- Server-side rendering or a Next.js build of the kit (see the open questions).
- A company's business components (product cards, banners): an Eolent application does not show such content.

## Open questions (for each company before its package is built)

1. **A shared host application or a standalone one?** A shared host (often Next.js) gives one sign-in and one navigation; the Eolent shell gives both too. Inside such a host the shell needs an embedded mode without its own frame, the sign-in goes through the host's (fine when it is OIDC), and the screens must run inside the host as client components. A standalone application needs none of that. An embedded mode of the shell would be its own plan.
2. **Access to the packages.** A company's design system is usually on a private registry; the application's builds and CI need a token for it.
3. **Versions.** The kit needs React 19. The design system's React version and styling tool, and whether it assumes a framework or server-side rendering, decide whether its package can be built as planned.
4. **More than one design language.** Some companies have a second one for a group of tools; which applies is the company's call.
5. **Accessibility.** The contract tests check the kit's own behaviour (roles, labels, focus, keyboard); an implementation that wraps another library must keep it.

## Order

One pull request at a time, each merged before the next: DS1a, DS1b, DS1b-2, then the screens (DS1c shell first, because every other package uses it, then identity, tenants, audit, parties, invoicing), DS1i, DS1j. G1 may land before or between them (decision 9). A company's package can start as soon as DS1b is merged, because every part of the contract exists then; but until DS1c to DS1i are merged the screens still write their own classes, so the package controls the components and not yet the page. Its screens are fully on-brand once DS1i is merged.
