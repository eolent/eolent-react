# @eolent/ui

## 0.2.0-alpha.6

### Minor Changes

- The audit log list is a `DataGrid`: sort by time (newest first by default), a filter in the header of each column, and the sort and filters in the address as the API names them (`?sort=occurredAt&filter[outcome]=denied`; the older `?outcome=denied` links no longer filter). The record id and the trace id are columns now (hidden at first; the columns menu shows them). `DataGrid` range filters take `type: "datetime"` for a date and a time to the minute, and a column can start hidden (`initiallyHidden`).
- New: `DataGrid`, a table for lists that the server pages, sorts and filters (G1a of `docs/plans/data-grid.md`). It has sort buttons with `aria-sort` and multi-column sort, a filter row (text, select, date and number range), a columns menu and the open-row mark; it holds no data, so the caller passes the rows, the sort and the filter values and gets the changes back. It runs on TanStack Table (new runtime dependency of `@eolent/ui`, ADR 0005), and no TanStack type is in its interface.
- New parts for the audit screens (DS1f of `docs/plans/design-system-seam.md`): `DetailList` and `Detail`, the read-only fields of a record as a description list (`<dl>`, each field a `<dt>` label above its `<dd>` value, in columns that change with the width), and `caps` on `Text` and `Heading` (capitals spaced a little, for a small label such as a kind). Nothing looks different with the default kit.
- New part `Code` for the tenants screens (DS1e of `docs/plans/design-system-seam.md`): an identifier, a code or a path in a fixed-width font (`<code>`), with an optional `size` (a `TextSize`) and `boxed` (set apart on a quiet background, for a value a person reads out or copies, such as a tenant id). Nothing looks different with the default kit.
- `@eolent/ui` is now a contract with a default implementation (DS1a). New stylesheet entry point `@eolent/ui/styles.css`: it imports Tailwind CSS, the theme and the kit's own sources, so an application's stylesheet needs only `@import "@eolent/ui/styles.css";` in place of the Tailwind import, the theme import and the `@source` line for the kit. `@eolent/ui/theme.css` stays exported. The README now documents every export as the contract (props, roles, labels, keyboard, focus, what each variant means), the stylesheet entry point and the token variables (`--background`, `--foreground`, `--card`, `--muted`, `--primary`, `--secondary`, `--destructive`, `--success` with their `-foreground`, `--border`, `--input`, `--ring`, `--radius`). `DataGrid` is part of the contract: its behaviour tests now run as contract tests. The web project template imports `@eolent/ui/styles.css`. Nothing changes on screen.

`Dialog` no longer calls `onClose` for a close the caller causes by setting `open` to false, only for the user's own (Escape, a form with `method="dialog"`). So `ConfirmDialog` no longer calls `onCancel` after a confirmed action when the caller closes it; before, a cancel handler with a side effect (the shell's "Leave without saving?" forgot a pending create request) also ran after a confirm.

- New contract parts for the frame of an application and what floats over a page (DS1c-1 of `docs/plans/design-system-seam.md`): `AppFrame`, `SkipLink`, `AppHeader`, `AppNavToggle`, `AppBody`, `AppNav`, `AppNavNote`, `AppNavGroup`, `AppNavLink`, `AppMain`, `Kbd`, `UserButton`, `Popover`, `PopoverPanel`, `PopoverSection`, `Listbox`, `ListboxOption`, `ToastRegion`, `Toast`, `Checkbox`, `DialogFooter`, `Link` and `AlertActions`. New props: `Button size="xs"`, `Input numeric`, `FormField wide`, and `action` and `actionGap` of `AlertDescription`. The default kit draws them as the shell draws its frame today, so a screen that moves to them looks the same; another implementation draws them with its own components.
- New parts for the identity screens (DS1d of `docs/plans/design-system-seam.md`): `Choice` (the browser's plain checkbox with its label, an optional quiet `detail` and a `level` to indent it under the choice it belongs to), `Fieldset` (a framed group of controls named by its `legend`), a `maxWidth` prop of `Input` and `Select` on the new `ControlWidth` scale (`xs`, `sm`, `md`, `lg`: how wide a filter of a toolbar may be at most), and `as` of `Stack` (`ul` or `ol`, for a list). **Breaking for a caller that passed a `ref` to `Stack`:** `Stack` takes the props every element has (`HTMLAttributes<HTMLElement>`) instead of those of `<div>`, because its element may now be a list, so it no longer takes a `ref` (no screen of the kit passed one); wrap the content in an element of your own to hold a ref. Nothing looks different with the default kit.
- New parts and props for the invoicing screens (DS1h of `docs/plans/design-system-seam.md`): `Aside` (the side column of a `Columns aside`, `sticky` from a breakpoint), `Panel` (a quiet framed box that sums something up, such as the totals of an invoice), `FieldAction` (the button of a form whose fields stand in columns, on the line of their controls from `inRowFrom` up), `RowActions` (the buttons of a table row, which wrap in a narrow cell), `look` on `Detail` (`field`, `plain`, `row`, `total`) with `size` and `note` on `DetailList`, `align` on `Columns` (and `Columns aside` is now one `minmax(0, 1fr)` column below its breakpoint, `grid-cols-1`, so wide content such as a table that scrolls in its own frame cannot widen the page; content that relied on widening it scrolls or wraps instead), `gap` on `Page` and `Section`, `footer` on `Section` (a bar of actions that stays at the bottom of the window), `valign`, `numeric` and `nowrap` on `TableCell`, `inline` on `Link` and `italic` on `Text` and `Heading`. Nothing looks different with the default kit.
- `@eolent/ui` gains the layout, text and icon parts of the contract (DS1b), so a screen can say what it means instead of writing classes: `Page` (the title as the page's one `h1`, its actions, its body and what opens under it), `Section` (a framed region named by its heading), `Stack`, `Inline`, `Columns` (columns by breakpoint, or a content and a side column with `aside`), `Toolbar`, `Text` (size, weight, tone), `Heading` (a level apart from its size) and `Icon` (decorative unless labelled) with the closed type `IconName` and the list `iconNames`. They take named steps, not sizes: a gap `xs` to `xl`, a breakpoint `sm`, `md` or `lg`, a text size `sm`, `base`, `lg` or `xl` (types `Gap`, `Breakpoint`, `Responsive`, `TextSize`, `TextWeight`, `TextTone`). The default kit maps each step to the Tailwind class the screens use today. No screen uses the parts yet, so nothing changes on screen.
- New parts for the parties screens (DS1g of `docs/plans/design-system-seam.md`): `ActionRow` (an action with the sentence that says what it does; the sentence describes the control for assistive technology), `TreeItem` (an entry of a tree shown as an indented list, with a `level`) and `actions` of `TableCell` (the cell of a row's buttons, side by side). Nothing looks different with the default kit.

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
