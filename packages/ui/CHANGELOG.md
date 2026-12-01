# @eolent/ui

## 0.1.0-alpha.2

### Patch Changes

- Released together with `Eolent.*` 0.1.0-alpha.2, which fixes the packaging of the `Eolent.Templates` package (the published alpha.1 wrote folders instead of the files `Dockerfile` and `Caddyfile`). A generated web project asks npm for the kit at the version of the tool that made it, so the kit has the same version; the code of this package is unchanged.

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
