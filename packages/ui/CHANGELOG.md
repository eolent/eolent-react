# @eolent/ui

## 0.2.0-alpha.20

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.19

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.18

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.17

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.16

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.15

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.14

### Minor Changes

- A select filter of a `DataGrid` column can word its empty first option itself: `filter: { kind: "select", options, anyLabel }` (default: the grid's `labels.any`). The users list uses it for the "Awaiting a move" filter, which now reads "Any" (Czech "Jakékoli") instead of "Any state".

## 0.2.0-alpha.13

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.12

### Minor Changes

- Every `ListPage` has _Export to Excel_: an `.xlsx` file with every row of the list as it is filtered, searched and sorted, and the columns shown. Dates, numbers and yes/no are typed cells. The file is made in the browser from the list's own `load`, so it holds only what the person may read. A list of more than 10,000 rows (`exportLimit`) asks before it exports the first ones; a long export shows its progress and can be cancelled; `exportable: false` takes the button away.

  **For the screens of an application** (the button is there without any change): use `...pageParameters(query, 25)` for `limit` and `cursor` in `load`, so an export reads 200 rows a call and knows how many there are; give a column drawn as a badge or a linked record a `value`, otherwise the file has its raw property (an id). Newly generated screens use `pageParameters` already.

  **For a design system of your own:** `DataGrid` has the optional `onVisibleColumnsChange`; without it an export holds every column.

- `CodeBlock` (C1 of `docs/plans/code-block.md`): a long text shown as a read-only preview with a button that opens the whole text in a wide dialog (edited there when the screen passes `onChange`) and a button that copies it. `Dialog` takes `wide` for it. A bug fix: a `Textarea` with `mono` had a fixed height (`h-24`), so `rows` had no effect and a screen could not make it taller; it now has a minimum height of the same size, so a box without `rows` looks as before and one with `rows` is as tall as asked.

## 0.2.0-alpha.11

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.10

### Minor Changes

- A refusal of a page action can show as an error toast instead of in the page (list page plan L1b). `Toast` of `@eolent/ui` takes `tone="error"` (a contract change: the README, the contract tests and the plain proof kit have it). In `@eolent/shell`, `useToast().problem(refusal)` shows the problem's title, detail and trace id with a copy button; it stays until closed, has `role="alert"`, and outlasts every older success or info toast; only when three refusals are open does the oldest refusal make room (the newest toast is always shown). `notify` takes `success` or `info`, as before (the type is now named `NoticeTone`). `useChange().run(call, { failure: "toast" })` sends a refusal there, keeping a `412` and field errors in `problem`. `ProblemAlert` and the toast show the generic title for a title that is its own key (`<code>.Title`), which a backend sends when it has no message for the code.
- A `Toolbar` that holds a `FormField` lines its controls up by the control (list page plan L1b, decision 6): every field's label on one line, every control and every button beside the fields on the next, and a help or error text below its control without lifting that field's label. A toolbar without a field is unchanged. A contract change: the README, the contract tests and the plain proof kit have it. An application that already puts a `FormField` in a `Toolbar` sees that row line up by the control after the update; its labels stay on one line.
- The read side of a record (L2a of the record page plan). `FieldSpec` of `@eolent/shell/forms` is now a type that also describes how a record's field is read: `readOnly`, `formOnly`, `secret` with `setField`, `display` (`text`, `date`, `datetime`, `number`, `money`, `boolean`, `badge`, `code`, `link`, `record`), `tones`, and for `money` its `currencyField` or `currency` and for `record` its `recordBase` (a `money` field without its currency or a `record` field without its page no longer compiles). `RecordFields` shows a record with that description: a `DetailList` in the columns of the two-column form, values formatted in the user's culture, an empty value as a dash read as "Not set", a secret only as set or not set. `Fields` shows a `readOnly` field as text and makes a `secret` a password box, and validation skips a `readOnly` field. New `useDateTime` in `@eolent/shell`: date and time in the browser's time zone. New English and Czech texts `shell.record.*`. `Detail` of `@eolent/ui` takes `wide` to take the whole row of its `DetailList`, and the label of `FormField` has the id `${htmlFor}-label`; an implementation of the contract adds both.

### Patch Changes

- `@eolent/ui` uses tailwind-merge 3.7.3, and the lock file a new web project starts with follows it.

## 0.2.0-alpha.9

### Patch Changes

- `DialogFooter` keeps a space of its own above it, so its sticky bar no longer covers the last lines of the form above it (the help or error text of the last field). Hosts need no gap of their own.

## 0.2.0-alpha.8

### Patch Changes

- `DataGrid` renders every column's `cell` through one component type, so columns built on every render no longer remount their cells.

## 0.2.0-alpha.7

### Patch Changes

- No change of its own; released in lockstep with `Eolent.*` 0.2.0-alpha.7.

## 0.2.0-alpha.6

### Minor Changes

- `DataGrid` range filters take `type: "datetime"` for a date and a time to the minute, and a column can start hidden (`initiallyHidden`); the columns menu shows it (G1c).
- New: `DataGrid`, a table for lists that the server pages, sorts and filters (G1a of `docs/plans/data-grid.md`). It has sort buttons with `aria-sort` and multi-column sort, a filter row (text, select, date and number range), a columns menu and the open-row mark; it holds no data, so the caller passes the rows, the sort and the filter values and gets the changes back. It runs on TanStack Table (new runtime dependency of `@eolent/ui`, ADR 0005), and no TanStack type is in its interface.
- New parts for the audit screens (DS1f of `docs/plans/design-system-seam.md`): `DetailList` and `Detail`, the read-only fields of a record as a description list (`<dl>`, each field a `<dt>` label above its `<dd>` value, in columns that change with the width), and `caps` on `Text` and `Heading` (capitals spaced a little, for a small label such as a kind). Nothing looks different with the default kit.
- New part `Code` for the tenants screens (DS1e of `docs/plans/design-system-seam.md`): an identifier, a code or a path in a fixed-width font (`<code>`), with an optional `size` (a `TextSize`) and `boxed` (set apart on a quiet background, for a value a person reads out or copies, such as a tenant id). Nothing looks different with the default kit.
- `@eolent/ui` is now a contract with a default implementation (DS1a). New stylesheet entry point `@eolent/ui/styles.css`: it imports Tailwind CSS, the theme and the kit's own sources, so an application's stylesheet needs only `@import "@eolent/ui/styles.css";` in place of the Tailwind import, the theme import and the `@source` line for the kit. `@eolent/ui/theme.css` stays exported. The README now documents every export as the contract (props, roles, labels, keyboard, focus, what each variant means), the stylesheet entry point and the token variables (`--background`, `--foreground`, `--card`, `--muted`, `--primary`, `--secondary`, `--destructive`, `--success` with their `-foreground`, `--border`, `--input`, `--ring`, `--radius`). `DataGrid` is part of the contract: its behaviour tests now run as contract tests. The web project template imports `@eolent/ui/styles.css`. Nothing changes on screen.
- **Breaking (behaviour): `Dialog` calls `onClose` only for a close the user makes** (Escape, a form with `method="dialog"`), no longer when the caller closes it by setting `open` to false. So `ConfirmDialog` no longer calls `onCancel` after a confirmed action that the caller closes; before, a cancel handler with a side effect also ran after a confirm (the shell's "Leave without saving?" forgot a pending create request). To migrate: code that relied on `onClose` running after it set `open` to false runs that code itself where it closes the dialog.
- New contract parts for the frame of an application and what floats over a page (DS1c-1 of `docs/plans/design-system-seam.md`): `AppFrame`, `SkipLink`, `AppHeader`, `AppNavToggle`, `AppBody`, `AppNav`, `AppNavNote`, `AppNavGroup`, `AppNavLink`, `AppMain`, `Kbd`, `UserButton`, `Popover`, `PopoverPanel`, `PopoverSection`, `Listbox`, `ListboxOption`, `ToastRegion`, `Toast`, `Checkbox`, `DialogFooter`, `Link` and `AlertActions`. New props: `Button size="xs"`, `Input numeric`, `FormField wide`, and `action` and `actionGap` of `AlertDescription`. The default kit draws them as the shell draws its frame today, so a screen that moves to them looks the same; another implementation draws them with its own components.
- **Breaking: `Stack` no longer takes a `ref`** (see the end of this entry). New parts for the identity screens (DS1d of `docs/plans/design-system-seam.md`): `Choice` (the browser's plain checkbox with its label, an optional quiet `detail` and a `level` to indent it under the choice it belongs to), `Fieldset` (a framed group of controls named by its `legend`), a `maxWidth` prop of `Input` and `Select` on the new `ControlWidth` scale (`xs`, `sm`, `md`, `lg`: how wide a filter of a toolbar may be at most), and `as` of `Stack` (`ul` or `ol`, for a list). **Breaking for a caller that passed a `ref` to `Stack`:** `Stack` takes the props every element has (`HTMLAttributes<HTMLElement>`) instead of those of `<div>`, because its element may now be a list, so it no longer takes a `ref` (no screen of the kit passed one); wrap the content in an element of your own to hold a ref. Nothing looks different with the default kit.
- New parts and props for the invoicing screens (DS1h of `docs/plans/design-system-seam.md`): `Aside` (the side column of a `Columns aside`, `sticky` from a breakpoint), `Panel` (a quiet framed box that sums something up, such as the totals of an invoice), `FieldAction` (the button of a form whose fields stand in columns, on the line of their controls from `inRowFrom` up), `RowActions` (the buttons of a table row, which wrap in a narrow cell), `look` on `Detail` (`field`, `plain`, `row`, `total`) with `size` and `note` on `DetailList`, `align` on `Columns` (and `Columns aside` is now one `minmax(0, 1fr)` column below its breakpoint, `grid-cols-1`, so wide content such as a table that scrolls in its own frame cannot widen the page; content that relied on widening it scrolls or wraps instead), `gap` on `Page` and `Section`, `footer` on `Section` (a bar of actions that stays at the bottom of the window), `valign`, `numeric` and `nowrap` on `TableCell`, `inline` on `Link` and `italic` on `Text` and `Heading`. Nothing looks different with the default kit.
- `@eolent/ui` gains the layout, text and icon parts of the contract (DS1b), so a screen can say what it means instead of writing classes: `Page` (the title as the page's one `h1`, its actions, its body and what opens under it), `Section` (a framed region named by its heading), `Stack`, `Inline`, `Columns` (columns by breakpoint, or a content and a side column with `aside`), `Toolbar`, `Text` (size, weight, tone), `Heading` (a level apart from its size) and `Icon` (decorative unless labelled) with the closed type `IconName` and the list `iconNames`. They take named steps, not sizes: a gap `xs` to `xl`, a breakpoint `sm`, `md` or `lg`, a text size `sm`, `base`, `lg` or `xl` (types `Gap`, `Breakpoint`, `Responsive`, `TextSize`, `TextWeight`, `TextTone`). The default kit maps each step to the Tailwind class the screens use today. No screen uses the parts yet, so nothing changes on screen.
- New parts for the parties screens (DS1g of `docs/plans/design-system-seam.md`): `ActionRow` (an action with the sentence that says what it does; the sentence describes the control for assistive technology), `TreeItem` (an entry of a tree shown as an indented list, with a `level`) and `actions` of `TableCell` (the cell of a row's buttons, side by side). Nothing looks different with the default kit.
- The contract tests are published as `@eolent/ui/contract` (`describeUiContract`, `definedVariables`, `colourTokens`, `tokenVariables` and their types), so a company's own implementation of `@eolent/ui` runs them from a test file of its own; that test file needs Vitest, `@testing-library/react`, `@testing-library/dom` and jsdom, which the implementation adds as development dependencies of its own. A contract test that counted the `<span>`s of a `ListboxOption` now checks behaviour only (no slot leaves an empty element), and a responsive value whose `base` is given as `undefined` keeps the part's default instead of losing it. The guide "Bring your own design system" (`docs/design-system.md` in the repository) walks through the contract, the alias with its override, the contract tests, what the shell needs (the theme switch, the phone layout) and pointing an agent at a design system's MCP server.
- New parts for the web template and the samples (DS1i of `docs/plans/design-system-seam.md`): `Standalone` (content alone in the window, outside the `AppFrame`: the sign-in page with `narrow`, the spinner while the application starts; `padding` is a `Gap` step or `none`, `xl` unless given), `CornerActions` (controls floating in the bottom end corner of the window), `separated` on `Stack` (set apart by a line above it, as the part of a record that removes it) and `mono` on `Textarea` (a box for a code or a token pasted in), with `TextareaProps`. Nothing looks different with the default kit.

## 0.2.0-alpha.5

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.5 and the first release of `@eolent/web` (no change in this package).

## 0.2.0-alpha.4

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.4 (no change in this package). The .NET release gives each clone of the reference identity provider its own Docker Compose project, so a reset in one clone no longer deletes another clone's data.

## 0.2.0-alpha.3

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.3 (no change in this package). The .NET release changes the command line tool for agents (migrations restore a stale host, `add_entity` takes a reference field) and `Eolent.Architecture` (no NetArchTest.Rules).

## 0.2.0-alpha.2

### Patch Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.2 (no change in this package). The .NET release fixes the `eolent` MCP server's restores with NuGet's signature check on and pins old transitive packages to supported versions.

## 0.2.0-alpha.1

### Minor Changes

- Released in lockstep with `Eolent.*` 0.2.0-alpha.1 (no change in this package). `@eolent/parties` and `@eolent/invoicing` are no longer published from this repository: their 0.2.0-alpha.1 comes from `eolent-parties-react` and `eolent-invoicing-react` (hub ADR 0013).

## 0.1.0-alpha.2

### Patch Changes

- Released in lockstep with `Eolent.*` 0.1.0-alpha.2 (no change in this package).

## 0.1.0-alpha.1

### Minor Changes

- 69b49f5: Forms show a refusal where the user is looking: `Fields` focuses the first field the backend refused (scrolling it into view in a long dialog) and marks required fields with an asterisk (`FormField` gets a `required` prop); `ProblemAlert` scrolls into view when it appears and has a "Copy reference" button for the trace id (`shell.error.copy`, `shell.error.copied`).
- b34976b: Confirming an invoice and deleting a draft ask first. `ConfirmDialog` (ui) says what will happen with a confirm and a cancel button; the invoice editor uses it for "Confirm and take the number" (customer, number of lines, that the invoice gets the next number and becomes read only) and for "Delete the draft". A draft without lines says why it cannot be confirmed, and the action bar of the editor stays at the bottom of the card while the lines scroll.
- 21918d2: Lists say what to do and read better. `EmptyState` (ui) shows a sentence and the create button of the list when it has no records yet (companies, people, invoices, master data); with filters set the list says "Nothing to show" instead. `useDate` (shell) writes calendar dates for the reader's culture; the invoice list and the read-only invoice use it. The invoice list has visible labels on its date filters, a Due date column, a Seller column when the tenant has more than one seller, and a muted draft number; the read-only invoice leaves out an empty language and note.
- b306869: For the screens of the business modules: `@eolent/ui` gets `Textarea`, `Select`, `FormField`, `Tabs`, `Dialog` (the native element) and `LoadMore`; `@eolent/shell/data` gets `useResource`, `useList` (keyset paging), `useChange` (pending state, idempotency key, field errors, 412), `fieldErrors` and `createMessageCatalog` (module messages with their own prefix).
- b55e159: First version of the UI kit: the theme (`@eolent/ui/theme.css`, Tailwind 4 tokens, light and dark under a `.dark` class), `applyTheme()`, `cn()`, and the base components in the style of shadcn/ui: Button, Input, Label, Card, Badge, Alert, Skeleton, Spinner and Table.
- e41016d: Leave a form without losing it by accident, and a proper heading structure. `useUnsavedChanges(dirty)` tells the shell that a form holds input that is not saved: a move from the menu, the "Go to" palette or a record link asks "Leave without saving?", and closing the tab shows the browser's question. The edit forms of a company, person, seller and invoice header use it. `CardTitle` takes `as="h1" | "h2"`: the main card of every page is the page's `h1`, a record that opens under it an `h2`. The "Go to" button shows ⌘ K on Apple devices.

### Patch Changes

- 8fe4adc: The outline and ghost buttons set their own text colour, so they are readable in dark mode outside a wrapper that sets the page colours.
