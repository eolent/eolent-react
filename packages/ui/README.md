# @eolent/ui

The UI kit: Tailwind CSS theme tokens (light and dark) and the base components.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/ui
```

```css
@import "@eolent/ui/theme.css";
```

## Using it

Tailwind CSS 4 and components in the style of shadcn/ui, copied as source and owned here (no component package is installed). Import `@eolent/ui/theme.css` after Tailwind and add the package to Tailwind's sources. Components take the standard props of their element and a `className`; text they show is passed in already localized.

## API

### `@eolent/ui`

- `cn` (function): Joins class names and lets a later Tailwind class override an earlier one (`cn("p-2", "p-4")` is `p-4`).
- `applyTheme` (function): Puts the `dark` class on the element (usually `document.documentElement`) as the theme asks, and returns what applies.
- `resolveTheme` (function): The mode that applies now: `system` follows the browser's colour scheme.
- `ThemeMode` (type): `"light" | "dark" | "system"`.
- `Alert` (function): A message block; `role="alert"` for a destructive one so assistive technology announces it, `status` otherwise.
- `AlertDescription` (function): The body text of an `Alert`.
- `AlertTitle` (function): The title of an `Alert`.
- `Badge` (function): A small label (a state, a count).
- `Button` (function): A button; `variant` and `size` pick the style (`buttonVariants`).
- `Card` (function): A card; its parts are `CardHeader`, `CardTitle` and `CardContent`.
- `CardContent` (function): The body of a `Card`.
- `CardHeader` (function): The head of a `Card`: the title and its actions.
- `CardTitle` (function): The title of a card. It is a level 3 heading unless the page says otherwise: the main card of a page passes `as="h1"` (the page's one `h1`), the card of a record that opens under it `as="h2"`.
- `ConfirmDialog` (function): A question before something that cannot be taken back: what will happen, a button to do it and one to leave it. While `pending` neither button works and Escape is ignored. The texts are passed in already localized; the caller sets `open` to false in `onCancel` (and after the action is done).
- `DataGrid` (function): A table for a list that the server pages, sorts and filters: sort buttons in the headers (`aria-sort`; a click replaces the sort, Shift adds a column, a third click removes it), a filter row (text, select or date and number range, each with a label), a columns menu, the open row `aria-selected`, and the empty and loading states. It holds no data and no address: the caller passes `columns`, `rows`, `sort` and `filters` and gets `onSortChange` and `onFiltersChange` back, then starts the list again from the first page. A column is sortable or filterable only if the caller says so, from `x-eolent-sortable` and `x-eolent-filterable` of the operation. Filter keys are the API's (`id`, `id[gte]`, `id[lte]`). A text filter is reported once, 300 ms after the last key (`filterDelay`); select and range filters are reported at once. Hiding a column in the columns menu also clears that column's filter and sort (through the same callbacks), so no filter stays applied without a visible control; the two callbacks come one after the other from the same render, so a caller that keeps both in the address applies them together (one `update`, or functional updates), or the second write can undo the first. `columns` and `rows` must be stable. Texts come in through `labels`.
- `DataGridLabels` (type): The localized texts of a `DataGrid` (`filterBy`, `from`, `to`, `any`, `columns`, `loading`).
- `DataGridProps` (type): The props of `DataGrid`.
- `GridColumn` (type): One column of a `DataGrid`: `id` (the API's property), `header`, `cell`, and optionally `sortable`, `filter`, `hideable` and `className`.
- `GridFilter` (type): The filter control of a column: `text`, `select` with its options, or `range` of `date` or `number`.
- `GridFilters` (type): The filter values of a `DataGrid` by key; a missing or empty key is no filter.
- `GridSort` (type): One sorted column, `{ id, desc }`; the list is in priority order.
- `Dialog` (function): A modal dialog on the native `<dialog>` element: focus handling, Escape and the backdrop are the browser's. `onClose` is called when it closes by any means (the buttons, Escape, the backdrop), and the caller **must set `open` to false in it**: the component does not keep a state of its own, so a caller that ignores `onClose` is left with `open` true on a closed dialog.
- `EmptyState` (function): What a list shows when it has nothing: a sentence and, when the user may add the first record, the button for it.
- `FormField` (function): A labelled form field: the label, the control (the child, which must have the `id` that `htmlFor` names), a help text and the error of the field. The error is announced (`role="alert"`) and linked to the control through `aria-describedby` by the caller (`${htmlFor}-error`, `${htmlFor}-help`). Texts are passed in already localized.
- `Input` (function): A text input in the kit's style; it takes the props of `<input>`.
- `Label` (function): A form label.
- `LoadMore` (function): The "more" of a keyset-paged list: shown while the backend has another page, busy while one is loading. The label is passed in already localized.
- `Select` (function): A native `<select>` in the style of the kit: the options are its children (`<option>`), so the browser's own keyboard and screen reader support stay.
- `Skeleton` (function): A placeholder block shown while content loads.
- `Spinner` (function): A spinner with an accessible label (already localized text, passed by the caller). It takes no children: the label is its only content.
- `Table` (function): A table; its parts are `TableHeader`, `TableBody`, `TableRow`, `TableHead` and `TableCell`.
- `TableBody` (function): The body of a `Table`.
- `TableCell` (function): A cell of a `TableRow`.
- `TableHead` (function): A header cell of a `TableRow`.
- `TableHeader` (function): The head of a `Table`.
- `TableRow` (function): A row of a `Table`; `aria-selected` marks the open record.
- `Tabs` (function): Tabs: a controlled tab list with the roles and the keyboard behaviour of the ARIA pattern: the arrow keys, Home and End move the focus to the next tab and select it. Only the selected tab names its panel (`aria-controls`), because only that panel is rendered; the ids carry a prefix of their own so two tab lists on a page do not clash. The panel is the child.
- `Textarea` (function): A multi-line text input in the kit's style.
- `alertVariants` (value): The class variants of `Alert`.
- `badgeVariants` (value): The class variants of `Badge`.
- `buttonVariants` (value): The class variants of `Button`; a link can use them (`className={buttonVariants({ variant: "outline" })}`).
- `AlertProps` (type): The props of `Alert`.
- `BadgeProps` (type): The props of `Badge`.
- `ButtonProps` (type): The props of `Button`.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
