# @eolent/invoicing

## 0.2.0-alpha.8

### Patch Changes

- This copy is frozen and is not published from this repository (it is developed and released from its add-on repository). Released here only to keep the lockstep version.

## 0.2.0-alpha.7

### Patch Changes

- This copy is frozen and is not published from this repository (it is developed and released from its add-on repository). Released here only to keep the lockstep version.

## 0.2.0-alpha.6

### Patch Changes

- This copy is frozen and is not published from this repository: `@eolent/invoicing` is developed and released from `eolent-invoicing-react`, where the changes below are ported. Released here only to keep the lockstep version.
- The invoicing screens draw only with the parts of the `@eolent/ui` contract (DS1h of `docs/plans/design-system-seam.md`), so an application that swaps `@eolent/ui` for its own implementation gets on-brand invoicing screens. Two moves of the rounding table apply: the issue-date filters' label sits 2px closer to its field (row S1), and the entry row of a new invoice line stands in three equal columns (two rows) from 1024px wide instead of one row of six weighted columns from 1280px (rows B1 and C1). Nothing else looks or behaves differently with the default kit. A class attribute or a styling import in `packages/invoicing/src` now fails the lint.

## 0.2.0-alpha.5

### Patch Changes

- React lint rules are enforced (zero warnings); the code of this package follows them, with no change to its API or behaviour. Released in lockstep with `Eolent.*` 0.2.0-alpha.5 and the first release of `@eolent/web`.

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

- Version only, for the lockstep (private, not published from this repository; its 0.2.0-alpha.1 is published from its own repository, hub ADR 0013).

## 0.1.0-alpha.2

### Patch Changes

- Version only, for the lockstep (private, not published from this repository).

## 0.1.0-alpha.1

### Minor Changes

- 2426fdd: A company or a person is chosen with one combobox. The pickers (`EntityPicker`, `CompanyPicker`, `PersonPicker`) were a search box above a select of the first matches; they are now one box that shows the chosen name, searches the backend while the user types, and lists the matches to choose from with the mouse or the arrow keys, Enter and Escape (Enter does not submit the form; what was typed and not chosen is dropped when the box loses focus). The props and the backend calls are the same.
- 8a55700: A "+ Create" button in the header: modules register `create` entries (`CreateDefinition`, `registry.creates(access)`), a choice goes to the list page with `?new=1`, and the page opens its create dialog (`useCreateRequest`). Company, person, invoice and product are offered.
- 0fc4d38: Fewer pointless choices and clearer actions. A new invoice selects the only seller, and a new line selects the only tax rate and keeps the rate of the last line (the seller is marked required). The Actions tab of a company or a person says what Deactivate (hides, deletes nothing, can be undone) and Erase (removes the personal data for good, asks for the name) do.
- 33495cf: The "Add a line" form of a draft invoice is one entry row on a wide window (product, description, quantity, unit price, VAT rate and the button), and after a line is added the focus returns to its first field, so lines are typed with Tab and Enter.
- cd52f32: The filters of a list are in the address. `useSearchState(defaults)` keeps the filters of a list page in the query string (`/invoices?status=draft&from=2026-01-01`): a filtered list can be linked, reloaded and left with Back, typing replaces the history entry, a filter at its default value is left out, and a record that opens keeps the filters. `Shell` takes an optional `search` and its `onNavigate` gets `{ replace }`; a host that gives neither keeps the filters as plain state. The companies, people, memberships and invoices lists use it and have a "Clear filters" button.
- ff743e0: `Fields` has two more field types, `checkbox` (the value is the text `"true"` or `"false"`) and `datetime` (a `datetime-local` input). The helpers that turn typed text into JSON values are exported from `@eolent/shell/forms`: `numberOrNull`, `integerOrNull` (moved from `@eolent/invoicing`, which now imports them) and the new `booleanOrNull`. Generated screens (`eolent entity add --ui`) use them.
- 9cf66ec: A line of a draft invoice is changed in its own row (description, quantity, price and VAT rate become fields; Enter saves, Escape cancels) instead of in a dialog. Only what changed is sent, with the invoice's version; a refusal for a changed invoice keeps what was typed.
- b34976b: Confirming an invoice and deleting a draft ask first. `ConfirmDialog` (ui) says what will happen with a confirm and a cancel button; the invoice editor uses it for "Confirm and take the number" (customer, number of lines, that the invoice gets the next number and becomes read only) and for "Delete the draft". A draft without lines says why it cannot be confirmed, and the action bar of the editor stays at the bottom of the card while the lines scroll.
- d114668: The totals of an invoice are a summary beside the lines on a wide window (sticky while the lines scroll) and below them on a narrow one: without VAT, the VAT of each rate with its base, the total and the due date.
- fc9bc28: The sales invoices screen: a filtered list, a new draft, the editor of a draft (header, lines with the price of the customer's list, the totals that the backend computes after every change), confirm, duplicate, delete, and the print link that opens the printable page in a new tab.
- 2ca183e: New package: the Invoicing master-data screens (sellers with bank accounts and number series, tax rates, units, products, customer groups, price lists with prices, the invoicing settings of a customer) as a frontend module for the shell, with English and Czech texts. `@eolent/shell/forms` gets the form fields, the create and patch bodies of a form and the stale-record notice that the screens of both modules share.
- 9ad8a1f: Countries, currencies and languages are chosen from a list. `FieldSpec.suggestions` shows a list that narrows while typing (a browser `datalist`) and `useIsoSuggestions()` gives the ISO 3166 countries, ISO 4217 currencies and ISO 639-1 languages named in the language of the user. The fields stay free text, so a value outside the list is still sent and the backend judges it. Used for the country and language of a company, address and person, the currency and print language of an invoice, the currencies of a seller and of a price list.
- baa3e16: A line of a draft invoice can be changed in place (description, quantity, price, VAT rate): a merge patch of only what changed with the invoice's version, a stale notice that keeps the typed values, and the totals read again from the backend.
- 21918d2: Lists say what to do and read better. `EmptyState` (ui) shows a sentence and the create button of the list when it has no records yet (companies, people, invoices, master data); with filters set the list says "Nothing to show" instead. `useDate` (shell) writes calendar dates for the reader's culture; the invoice list and the read-only invoice use it. The invoice list has visible labels on its date filters, a Due date column, a Seller column when the tenant has more than one seller, and a muted draft number; the read-only invoice leaves out an empty language and note.
- 10a69a1: The menu has sections. A menu entry may name a `group` (`sales`, `directory`, `catalog`, `settings`; any lowercase id): the shell lists the entries without a group first, then each group under its heading (`shell.group.<id>`, English in the shell's messages) in the order of its first entry. Parties and Invoicing put their entries in Sales (Invoices), Directory (Companies, People, Memberships), Catalogue (Products, Price lists, Customer groups, Units, Tax rates) and Settings (Sellers, Customer settings, Relationship names), with the daily work first.
- 29c4ca5: Numbers are typed more comfortably. `FieldSpec` gets `type: "decimal"` and `"integer"` (a numeric keyboard on a phone, right-aligned digits; the text is still sent for the backend to judge), used for quantity, unit price, VAT rate percent, conversion rate and payment terms. A line form with no product in the catalogue says where products are made and that a line can be typed without one.
- e177122: People and sellers open in the address like companies and invoices: `/people/:id` and `/sellers/:id`. The name in the list is a real link, the open row is marked, and a person or seller can be linked, reloaded and left with Back.
- 9628e35: An open record is in the address. Route paths may have parameters (`/invoices/:id`; `matchRoute` returns the route and the decoded values, `RouteMatch`), the shell gives a page its parameters (`useRouteParams`), and `useSelectedRecord` / `RecordLink` keep the record of a list page in the URL. The companies and invoices pages are also served at `/companies/:id` and `/invoices/:id`: the row is a real link, and a record can be linked, reloaded, opened in a new tab and left with Back. The menu entry of a list stays current while one of its records is open, and the document title follows it.
- f00a1b7: The "Go to" palette finds records: a module registers searches (`ModuleRegistration.search`, `SearchDefinition` with a `useSearch` hook; `registry.searches(access)`), and the palette runs them after two characters, with a short delay, and lists the results after the pages. Companies, people and invoices (by document number) are searched.
- 91297ed: What the user did is confirmed. The shell has toasts (`ToastProvider`, `useToast().notify`): a short message in a polite live region at the bottom of the window, closed after five seconds or with its button, at most three at a time; outside a shell they do nothing. `useChange().run` shows "Saved" after a change and "Created" after a create by itself, takes `success` for its own text or `null` for none, and a failure shows none (the page shows the problem). Confirming an invoice and deleting a draft say so ("Invoice confirmed", "Draft deleted"); asking for a print link says nothing.
- 530b642: Long forms use two columns. `Fields` takes `columns={2}` (two columns from the small breakpoint up; a textarea or a field marked `wide` takes the whole row); the detail forms of a company, person, seller and invoice, and the customer settings, use it, dialogs stay one column. The sentence of an action row (Deactivate, Erase) now describes its buttons for assistive technology.
- 68b3800: Removing an invoice line is quiet (a ghost button) and the toast offers Undo for ten seconds, which adds the line again; toasts can carry an action (`notify(message, tone, { label, run })`, `ChangeOptions.undo`).
- e41016d: Leave a form without losing it by accident, and a proper heading structure. `useUnsavedChanges(dirty)` tells the shell that a form holds input that is not saved: a move from the menu, the "Go to" palette or a record link asks "Leave without saving?", and closing the tab shows the browser's question. The edit forms of a company, person, seller and invoice header use it. `CardTitle` takes `as="h1" | "h2"`: the main card of every page is the page's `h1`, a record that opens under it an `h2`. The "Go to" button shows ⌘ K on Apple devices.

### Patch Changes

- 06521bf: Deactivating a company, person, seller, relationship name or catalog item, and removing a company address or a price, now ask first (ADR-0010-R2). `useAsk()` in the shell opens the question and runs the action only when it is confirmed; the texts are passed in by the caller.
- cc2e6cd: A searchable entity picker (`EntityPicker`, `useNamesById`) replaces the 200-item lookups: the memberships filters and form find companies and people by typing, and the list names its rows by reading each record, however many exist.
- 4a9541c: The menu of Invoicing has its entry for the invoices (the route existed, found by the end-to-end flow of the sales invoicing application).
- 4053db5: The buttons of a form in a dialog stay at the bottom of the dialog (`FormActions`) while a long form scrolls above them, so Create and Save are never below the fold. Used by the create and edit dialogs of companies, people, memberships, relationship names, sellers, invoices, master data and the line editor.
- 77d978a: The quantity and the tax rate of an invoice line are written with the decimal separator of the reader's culture (ADR-0010-R6), as the amounts already were.
- Updated dependencies [e9ac85a]
- Updated dependencies [308ecf3]
- Updated dependencies [0b2eb74]
- Updated dependencies [3808e18]
- Updated dependencies [268d018]
- Updated dependencies [8fe4adc]
- Updated dependencies [7c115ed]
- Updated dependencies [2426fdd]
- Updated dependencies [06521bf]
- Updated dependencies [722553c]
- Updated dependencies [dda45f8]
- Updated dependencies [1f5880f]
- Updated dependencies [8a55700]
- Updated dependencies [cc2e6cd]
- Updated dependencies [d9bbe03]
- Updated dependencies [cd52f32]
- Updated dependencies [4053db5]
- Updated dependencies [69b49f5]
- Updated dependencies [ff743e0]
- Updated dependencies [124817d]
- Updated dependencies [64bd24d]
- Updated dependencies [0f58ce4]
- Updated dependencies [198b5c2]
- Updated dependencies [b34976b]
- Updated dependencies [2ca183e]
- Updated dependencies [9ad8a1f]
- Updated dependencies [21918d2]
- Updated dependencies [10a69a1]
- Updated dependencies [29c4ca5]
- Updated dependencies [9628e35]
- Updated dependencies [f00a1b7]
- Updated dependencies [b306869]
- Updated dependencies [6a7e35a]
- Updated dependencies [40953cf]
- Updated dependencies [8eea117]
- Updated dependencies [c5db28e]
- Updated dependencies [91297ed]
- Updated dependencies [530b642]
- Updated dependencies [b55e159]
- Updated dependencies [68b3800]
- Updated dependencies [e41016d]
- Updated dependencies [ecf8f78]
  - @eolent/api-client@0.1.0-alpha.1
  - @eolent/ui@0.1.0-alpha.1
  - @eolent/shell@0.1.0-alpha.1
  - @eolent/core@0.1.0-alpha.1
