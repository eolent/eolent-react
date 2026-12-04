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

1. **`@eolent/ui` becomes a contract, and the current kit is its default implementation.** The contract is the list of exports with their typed props and their behaviour (keyboard, focus, `aria-*`, what a variant means), written down in the package's README and checked by tests that any implementation can run. Screens depend on the contract only.
2. **Screens use no styling classes of their own.** Everything a screen needs from the look goes through the contract. The missing parts are added to it:
   - layout: `Page` (title, actions, body), `Stack` (vertical or horizontal, gap from a small scale), `Grid` (columns by breakpoint), `Toolbar`, `Section`, `Inline`;
   - text: `Text` (size, weight, tone: default, muted, destructive) and `Heading`;
   - icons: `Icon` with a name from a fixed list (`add`, `edit`, `delete`, `search`, `close`, `menu`, `chevron-*`, `check`, `warning`, `info`, `user`, `sign-out`, `sun`, `moon`, ...), so an implementation maps the names to its own icon set.
     A `className` prop stays on every part for an application's own code, but the kit's screens do not use it.
3. **A CI check keeps it that way.** A lint rule fails on a `className` (or `class`) attribute in `packages/*/src` outside `packages/ui`, and on an import of Tailwind or `tailwind-merge` outside it. Tests and stories are exempt.
4. **A company's implementation is its own package, swapped in by the package manager.** A company publishes, say, `@example/eolent-ui`, built on its own components, tokens and icons, and an application uses it with an alias: `"@eolent/ui": "npm:@example/eolent-ui@<version>"` (pnpm and npm both support it). No screen changes and nothing is forked. The implementation runs the contract tests of decision 1.
5. **The kit has no dependency on a company's design system.** A company's package lives in its own repository and registry; this repository only gains the contract, its tests and a short guide "Bring your own design system".
6. **Styling of the default kit does not change.** Tailwind 4 and `theme.css` stay the default; the layout and text parts are written with the same tokens, so an application that does not swap the kit looks the same as today (the browser screenshots of the samples are the check).
7. **No styled-components, no runtime CSS-in-JS and no `!important` in the kit**, so the kit fits a company that forbids them.
8. **The grid of G1 is part of the contract from the start.** G1 builds on TanStack Table, which is headless, so the grid's logic (sorting, filters, columns, keyboard) stays in the kit and only its rendering is in the contract.

## Steps

**DS1a, the contract.** The README of `@eolent/ui` lists every export, its props and its behaviour; the contract tests are moved into a module that takes an implementation as a parameter (render each part, check the roles, the labels, the keyboard and the focus) and the default kit runs them. A changeset; no visible change.

**DS1b, the new parts.** `Page`, `Stack`, `Grid`, `Toolbar`, `Section`, `Inline`, `Text`, `Heading` and `Icon` (inline SVG for the names of decision 2) in `@eolent/ui`, with contract tests and a README bullet for each (`tests/readme-coverage.test.ts`).

**DS1c to DS1h, the screens, one package per pull request.** Shell, identity, tenants, audit, parties, invoicing: every `className` is replaced by a part of the contract. Each pull request proves that nothing moved: the browser tests pass, and the screenshots of the samples before and after are compared (light and dark, wide and phone width).

**DS1i, the web template and the samples.** The same for `packages/web/template` and `apps/*`, then the lint rule of decision 3 is switched on, so a new class outside `packages/ui` fails CI.

**DS1j, the guide and the proof.** A guide "Bring your own design system" in this repository: the contract, the alias, the contract tests, what an implementation must do for the shell (the theme switch, the phone layout), and how to point an agent at the company's design-system MCP server (`.mcp.json` in the application's repository). The proof is a second implementation in this repository's tests only, deliberately plain (unstyled HTML parts with their own CSS file), that passes the contract tests and runs the sample's browser tests, so the swap is shown to work without any company's packages.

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

One pull request at a time, each merged before the next: DS1a, DS1b, then the screens (DS1c shell first, because every other package uses it, then identity, tenants, audit, parties, invoicing), DS1i, DS1j. G1 may land before or between them; if it does, its grid joins the contract in the next DS1 pull request. A company's package can start as soon as DS1b is merged, since the contract is complete then; its screens are on-brand once DS1i is merged.
