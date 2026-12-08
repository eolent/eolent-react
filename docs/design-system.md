# Bring your own design system

Every Eolent screen (the shell, identity, tenants, audit, the add-on modules, the screens the `eolent web` command generates) draws only with the parts of one package, `@eolent/ui`. That package is a **contract** with a default implementation (Tailwind CSS and components in the style of shadcn/ui). A company with its own design system writes its own implementation of the contract as a package, and an application uses that package in place of `@eolent/ui`. No screen changes and nothing is forked: the screens look like the company's other tools because they are drawn with the company's components, tokens and icons.

This guide is for the people who build that package and the applications that use it. The names below (`@example/eolent-ui`, `design.example.com`) stand for your own.

## What the contract is

| Piece               | Where it is written down                                                                     | What an implementation does                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| The exports         | The `## API` section of the `@eolent/ui` README: every export, its props and its behaviour   | Exports every name, with the same props and the same behaviour (roles, labels, keyboard, focus) |
| The stylesheet      | `@eolent/ui/styles.css`, the one stylesheet an application imports                           | Ships its own `styles.css` with everything its parts need, already compiled                     |
| The token variables | The table "The token variables" of the README (`--background`, `--primary`, `--radius`, ...) | Defines each one, light on `:root` and dark under `.dark`, usually mapped to its own tokens     |
| The named scales    | The table "The scales" of the README: `Gap`, `Breakpoint`, `TextSize`, `ControlWidth`        | Maps each step to a value of its own scale                                                      |
| The icons           | `IconName`, a closed list of names (`add`, `edit`, `delete`, `search`, ...)                  | Draws each name with an icon of its own set                                                     |
| The contract tests  | `@eolent/ui/contract`, published with the package                                            | Runs them against its own exports and its own compiled `styles.css`                             |

The types are part of the contract too: an implementation is checked against the types of `@eolent/ui`, so a missing export or a prop of another type is a compile error before it is a test failure.

Screens use no classes and no inline styles of their own (a lint rule and a repository test hold that), so whatever a screen shows comes from the parts: change the parts and every screen changes with them.

## The package

The implementation is an ordinary npm package in the company's own repository and registry. It has `@eolent/ui` as a development dependency, at the version whose contract it implements, for the types and the contract tests:

```json
{
  "name": "@example/eolent-ui",
  "version": "0.2.1",
  "type": "module",
  "sideEffects": ["**/*.css"],
  "exports": {
    ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" },
    "./styles.css": "./dist/styles.css"
  },
  "peerDependencies": { "react": "^19.0.0" },
  "dependencies": { "@example/components": "7.2.0", "@example/tokens": "3.0.1", "@example/icons": "2.5.0" },
  "devDependencies": {
    "@eolent/ui": "0.2.0-alpha.5",
    "@testing-library/react": "16.3.3",
    "@testing-library/dom": "10.4.2",
    "jsdom": "31.0.1",
    "vitest": "5.1.2"
  }
}
```

- **The same export names, the same props.** Take the types from the contract instead of writing them again: `import type { ButtonProps, Gap, IconName } from "@eolent/ui";`, and for an export whose props have no named type, `type Ui = typeof import("@eolent/ui")` and `Parameters<Ui["Dialog"]>[0]`. Annotating an export with the contract's type (`export const cn: Ui["cn"] = ...`) makes the compiler check it.
- **Behaviour is the contract's, the look is yours.** Each bullet of the README says what the part is (the element it renders, its role, what a variant means, what the keyboard does). A `Button` is a `<button>` of `type="button"` unless the caller says `submit`; a `Dialog` is the native `<dialog>` opened with `showModal()`; `Tabs` move with the arrow keys, Home and End; `DataGrid` holds no data and reports what the user asked for. A part that wraps a component of your library keeps that behaviour: it passes the element's standard props, `aria-*` and `data-*` attributes and `className` on to the element.
- **Steps, not sizes.** A screen asks for `gap="md"`, `size="base"`, `maxWidth="sm"` or `columns={{ sm: 2 }}`; the README says what each step is meant for ("the controls of a toolbar", "the text of a page"), and you map it to your own scale. A responsive value (`{ base, sm, md, lg }`) changes at your breakpoints; a width that is not given keeps the value of the one below it, and a `base` that is missing or `undefined` keeps the part's default.
- **No runtime CSS-in-JS and no `!important`** in what you ship (decision 8 of the plan the contract comes from), so the kit fits a company that forbids them.
- **Text comes from the caller.** No part shows text of its own: every label, message and title is a prop or a child, already localized.
- **Your README is what an agent reads.** An application's tooling indexes `node_modules/@eolent/*/README.md`, and with the alias below that is your README. Keep the `## API` section of `@eolent/ui` in it (the same bullets, with notes of your own where your parts add something), so an agent writing a screen gets the right answers.

### `styles.css`

The application's stylesheet holds one line of the look, `@import "@eolent/ui/styles.css";`, and with the alias that is your file. It must bring everything your parts need (your library's CSS, your fonts, your tokens) and define the token variables of the contract:

```css
@import "@example/tokens/css/variables.css";
@import "@example/components/dist/components.css";

:root {
  --background: var(--example-surface-page);
  --foreground: var(--example-text-default);
  --primary: var(--example-action-primary);
  --primary-foreground: var(--example-on-action-primary);
  /* ...every colour token of the contract... */
  --radius: var(--example-radius-control);
}

.dark {
  --background: var(--example-dark-surface-page);
  /* ...every colour token again, for dark... */
}
```

Ship it compiled: the application does not run your styling tool (Panda CSS, vanilla-extract, a Tailwind preset of your own). The application's own CSS may use the token variables, which is why their names are fixed.

### Running the contract tests

The contract tests come with `@eolent/ui` as the entry point `@eolent/ui/contract`. They need Vitest, `@testing-library/react`, `@testing-library/dom` and jsdom, which `@eolent/ui` does not declare (so they never reach an application): your package lists them in its own development dependencies, as in the `package.json` above. One test file in your package runs them against your exports and your built stylesheet:

```tsx
// test/contract.test.tsx
// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import { describeUiContract } from "@eolent/ui/contract";
import * as ui from "../src/index.ts";

describeUiContract({
  name: "@example/eolent-ui",
  ui,
  stylesheet: () => readFile(new URL("../dist/styles.css", import.meta.url), "utf8"),
});
```

```bash
npm run build && npx vitest run
```

They render every part and check its element, its role and name, what it passes on, the keyboard of `Tabs`, the open and close of `Dialog` and `ConfirmDialog`, the sort, filter and column behaviour of `DataGrid`, the frame of the application, and that `styles.css` defines every token variable in light and in dark. They do not judge the look: that a gap step is wider than the one below it, that a `maxWidth` of `sm` is narrower than `lg`, or that the menu becomes a drawer on a phone is checked by your own review and by running an application (next sections).

When Eolent changes the contract (a new part, a new prop, a new icon name), the change comes with a changeset in the release notes of `@eolent/ui`, and raising the development dependency to that version makes your type check and the contract tests fail until your package has it too. Release your package for each Eolent version you support, and say which one in its README.

**Your version follows the Eolent minor.** The screen packages take `@eolent/ui` as a peer dependency of one minor (for Eolent 0.2 that is `>=0.2.0-alpha.0 <0.3.0`), and with the alias the version they see is your package's. So version your package inside the minor whose contract it implements (`0.2.0`, `0.2.1`, ... for Eolent 0.2; `0.3.0` when you follow Eolent 0.3): npm refuses to install a kit of another minor, and pnpm warns, so a kit built for an older contract cannot be put under newer screens by mistake. Within the minor your patch numbers are yours. Publish release versions there (`0.2.1`, not `0.2.1-beta.1`): by the rules of semantic versioning a prerelease matches a range only on the version tuple the range names, so `0.2.1-beta.1` is outside `>=0.2.0-alpha.0 <0.3.0` and npm refuses it; test a prerelease of your kit in a repository of its own, not under an application.

## What the shell needs from an implementation

The shell (`@eolent/shell`) is drawn with the frame parts: `AppFrame`, `SkipLink`, `AppHeader`, `AppNavToggle`, `AppBody`, `AppNav`, `AppNavNote`, `AppNavGroup`, `AppNavLink`, `AppMain`, `Kbd`, `UserButton`, `Popover`, `PopoverPanel`, `PopoverSection`, `Listbox`, `ListboxOption`, `ToastRegion` and `Toast`. Two things in them are behaviour that only your stylesheet can give, so the contract tests cannot check them:

- **The theme switch.** The person's menu offers light, dark and the system's setting; the shell calls `applyTheme(document.documentElement, mode, prefersDark)`, which puts the class `dark` on the root element or takes it off. Your `applyTheme` must do the same (the contract tests check it), and your `styles.css` must define the dark values of the token variables under `.dark`, and draw your parts in dark from them. If your design system switches dark mode another way (an attribute such as `data-theme="dark"`, a class of its own), map it in your CSS: `.dark { --example-theme: dark; ... }`, or select on both. The page itself (the `body`) takes its colours from `--background` and `--foreground`.
- **The phone layout.** Below the `md` breakpoint the menu is a drawer: `AppNav` is hidden unless `open`, and while `open` it lies over the page with a backdrop (the element before it, which closes it when clicked); `AppNavToggle`, the button that opens it, shows only below `md`; `AppNavNote` (who is signed in) shows only in the drawer. From `md` up the menu is beside the page and the toggle and the backdrop are hidden. Below `sm` the header leaves out the subtitle, the name beside the person's initials and the keyboard shortcuts (`Kbd`), and the controls of the header wrap onto a new row. `PopoverPanel` and a `floating` `Listbox` float over the page under what they belong to and stay inside the window; `ToastRegion` sits at the bottom of the window over the page; `DialogFooter` stays at the bottom of a dialog while a long form scrolls; `SkipLink` is invisible until it takes the focus. Check these with your package in an application at a phone width (390 px) and at a desktop width.

## Using it in an application

An application uses your package with a package alias: the name `@eolent/ui` resolves to your package. The screen packages (`@eolent/shell`, `@eolent/identity`, `@eolent/tenants`, `@eolent/audit` and the add-on modules) take `@eolent/ui` as a peer dependency, so they use the one the application installs, and the alias is the only change:

```json
{
  "dependencies": {
    "@eolent/shell": "0.2.0-alpha.5",
    "@eolent/ui": "npm:@example/eolent-ui@0.2.1"
  }
}
```

The same line works with pnpm, npm and Yarn. After the install, `node_modules/@eolent/ui` is your package, for the application and for every Eolent package in it, and there is one copy of it. If the install warns or fails about the peer `@eolent/ui`, your package's version is outside the Eolent minor of the screen packages (see "Your version follows the Eolent minor" above).

Then:

- **The stylesheet stays one line.** `src/styles.css` keeps `@import "@eolent/ui/styles.css";`, which is now yours.
- **Tailwind leaves.** An application made from the Eolent template has `@tailwindcss/vite` and `tailwindcss` in its development dependencies and the plugin in `vite.config.ts`, because the default kit needs them. With your package they are not needed: remove the plugin from `vite.config.ts` and the two packages from `package.json` (unless your own package asks for them).
- **The private registry.** Your package is usually on a private registry: the application's `.npmrc` names it for your scope (`@example:registry=https://npm.example.com/`), and its builds and CI need a read token for it.
- **Nothing else changes.** The screens, the generated screens and the application's own pages import `@eolent/ui` as before.

## Pointing an agent at your design system

An agent that works on the application (Claude Code, Cursor and others) reads two kinds of help: the Eolent documentation (the READMEs of the `@eolent/*` packages, through the Eolent command line's documentation search) and, if your design system has one, your design system's MCP server, which knows your components and tokens. Put the server into `.mcp.json` at the root of the application's repository, so every agent that opens the repository finds it:

```json
{
  "mcpServers": {
    "example-design-system": {
      "type": "http",
      "url": "https://design.example.com/mcp"
    }
  }
}
```

A server that runs as a local command is written with `"command"` and `"args"` instead (`{ "command": "npx", "args": ["-y", "@example/design-system-mcp@2.1.0"] }`, with an exact version). Add a short note to the application's `AGENTS.md` (or `CLAUDE.md`) that says how the two fit together, for example:

```markdown
## Design system

Screens use only the parts of `@eolent/ui` (here the company's implementation, `@example/eolent-ui`): no classes, no inline styles.
Ask the Eolent documentation which part a screen needs. Ask the `example-design-system` MCP server about our components and tokens
only when the application's own CSS needs a token, or when a part of `@example/eolent-ui` itself is changed (in its own repository).
```

The same `.mcp.json` belongs in the repository of your implementation package, where the agent does need your components and tokens to write the parts.

## Seen working

This repository holds a second implementation of the contract as a proof, in `tests/plain-ui/`: deliberately plain (the browser's own elements, a class of the kit on each, one CSS file of its own with its own palette and scale), with no `package.json`, never published and not supported. It passes the contract tests (`tests/plain-ui/contract.test.tsx`, run by `pnpm test`), and the behaviour tests of both sample applications run with it in place of `@eolent/ui` (`pnpm e2e:plain-ui` and `pnpm e2e:plain-ui:erp`, with the backends of the end-to-end tests running): sign-in, the lists, a record that opens, a create, the backend's validation error, the audit log, Czech, dark mode and sign-out. It runs them at a desktop width only, so it shows the behaviour of the swap, not the phone layout of the frame, which stays yours to check. The screenshot tests are not run with it: they hold the default look, and a different look must not match them. Having no package to point an alias at, the proof swaps the kit in the dev server's resolver (`tests/plain-ui/vite.ts`), which is what the alias does for an installed package.
