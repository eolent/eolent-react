# @eolent/ui

The UI kit: the contract that every Eolent screen draws with (components, a stylesheet entry point and the token variables), and its default implementation, Tailwind CSS 4 with components in the style of shadcn/ui.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/ui
```

```css
@import "@eolent/ui/styles.css";
```

## Using it

An application's stylesheet imports `@eolent/ui/styles.css` and nothing else of the look; its own CSS may use the token variables below. Components take the standard props of their element and a `className` for the application's own code; text they show is passed in already localized (the kit has no strings of its own).

This package is a **contract** with a default implementation. The contract is what this README says: the exports and their props and behaviour (the `## API` section), the stylesheet entry point and the names of the token variables. A company with its own design system can publish its own implementation of it and use it in place of this one with a package alias, `"@eolent/ui": "npm:<its package>@<version>"`, without changing a screen. The default implementation is Tailwind CSS 4 and components copied as source and owned here (no component package is installed).

## The contract

### The stylesheet entry point

`@eolent/ui/styles.css` is the one stylesheet an application imports. It must bring everything the implementation's components need and define the token variables. The default kit's file imports Tailwind CSS, `theme.css` and has the `@source` line for the kit's own sources, all relative to the package, so the application names neither Tailwind nor the kit's folders.

`@eolent/ui/theme.css` (the default kit's tokens mapped to Tailwind colours, without Tailwind itself) stays exported for applications that import it after Tailwind themselves; it is not part of the contract, and a new application imports `styles.css`.

### The token variables

Light values are defined on `:root`, dark values under the `.dark` class that `applyTheme` puts on the root element. An implementation may map them to its own tokens (`--primary: var(--brand-action);`).

| Variable                                    | Meant for                                                            |
| ------------------------------------------- | -------------------------------------------------------------------- |
| `--background`, `--foreground`              | The page and its text.                                               |
| `--card`, `--card-foreground`               | A card or a dialog and its text.                                     |
| `--muted`, `--muted-foreground`             | A quiet area (a hover, a placeholder) and secondary text.            |
| `--primary`, `--primary-foreground`         | The main action of a view and its text; the selected tab.            |
| `--secondary`, `--secondary-foreground`     | A secondary action and its text.                                     |
| `--destructive`, `--destructive-foreground` | An action that removes or cannot be taken back, an error.            |
| `--success`, `--success-foreground`         | A state that is done or fine.                                        |
| `--border`                                  | Borders and dividers.                                                |
| `--input`                                   | The border of a form control.                                        |
| `--ring`                                    | The focus ring.                                                      |
| `--radius`                                  | The corner radius of controls and cards; the same in light and dark. |

Every colour variable has a value in light and in dark; `--radius` is defined once.

### What every part does

- Each part renders the element its name says (a `Button` a `<button>`, a `Select` a native `<select>`, a `Table` a `<table>`) and takes the standard props of that element, which it passes on: an `id`, `aria-*` attributes, `data-*` attributes and event handlers given by the caller reach the element.
- Each part takes `className` and puts it on its element, for an application's own code. The kit's screens do not use it.
- Focus is visible on every control that takes it (the default kit draws a ring in `--ring`), and the keyboard behaviour is the native one of the element unless an export says otherwise (`Tabs`).
- No part shows text of its own: labels and messages are props or children, passed in already localized.
- No part uses runtime CSS-in-JS or `!important`.

### The contract tests

`packages/ui/contract/ui-contract.tsx` in the repository holds the contract tests: `describeUiContract({ name, ui, stylesheet })` takes an implementation (`ui`, all exports of the package) and a function returning its compiled `styles.css`, renders each part and checks the roles, the labels, the keyboard and the focus, and fails when a token variable is missing in light or in dark. The default kit runs them in `src/contract.test.tsx`; an implementation runs them against its own exports. `ui` is typed as the default kit's exports, so a missing export or one with other props is a type error, while exports an implementation adds of its own are allowed.

## API

### `@eolent/ui`

- `cn` (function): Joins class names and leaves out what is not a name (`false`, `null`, `undefined`). In the default kit a later Tailwind class overrides an earlier one of the same property (`cn("p-2", "p-4")` is `p-4`).
- `applyTheme` (function): `applyTheme(element, mode, prefersDark)` puts the `dark` class on the element (usually `document.documentElement`) when the mode resolves to dark and removes it otherwise, and returns what applies (`"light"` or `"dark"`). The dark values of the token variables are defined under that class.
- `resolveTheme` (function): `resolveTheme(mode, prefersDark)` returns the mode that applies now: `system` follows the browser's colour scheme (`prefersDark`), `light` and `dark` are themselves.
- `ThemeMode` (type): `"light" | "dark" | "system"`.
- `Alert` (function): A message block (`<div>`). Props: those of `<div>` and `variant`: `default` (information) or `destructive` (an error or a refusal). A destructive one has `role="alert"`, so assistive technology announces it; any other has `role="status"`; a `role` given by the caller wins. Its parts are `AlertTitle` and `AlertDescription`.
- `AlertDescription` (function): The body text of an `Alert` (`<div>`, the props of `<div>`).
- `AlertTitle` (function): The title of an `Alert` (`<h5>`, the props of `<h5>`).
- `Badge` (function): A small label for a state or a count (`<span>`). Props: those of `<span>` and `variant`: `default` (neutral emphasis), `secondary` (quiet), `destructive` (failed, cancelled), `success` (done, active) or `outline` (a plain tag). It is text, not a control: it takes no focus.
- `Button` (function): A `<button>`, `type="button"` unless the caller passes `type="submit"` (so a button in a form does not submit it by accident). Props: those of `<button>`, `variant` and `size`. `variant`: `default` (the main action of a view; one per view), `secondary` (another action), `destructive` (removes or cannot be taken back), `outline` (a quieter action beside the main one), `ghost` (an action in a toolbar or a row, with no frame until hover). `size`: `default`, `sm` (in a table row or a dense toolbar) or `lg`. A `disabled` button takes no click and no focus. The keyboard is the native one (Enter and Space press it).
- `Card` (function): A framed area of a page (`<div>`, the props of `<div>`); its parts are `CardHeader`, `CardTitle` and `CardContent`.
- `CardContent` (function): The body of a `Card` (`<div>`, the props of `<div>`).
- `CardHeader` (function): The head of a `Card`: the title and its actions (`<div>`, the props of `<div>`).
- `CardTitle` (function): The title of a card: a heading, level 3 unless the page says otherwise with `as`: the main card of a page passes `as="h1"` (the page's one `h1`), the card of a record that opens under it `as="h2"`. Props: those of a heading and `as` (`"h1"`, `"h2"` or `"h3"`).
- `ConfirmDialog` (function): A question before something that cannot be taken back: what will happen (the children), a button to do it and one to leave it, in a `Dialog` named by `title`. Props: `open`, `title`, `confirmLabel`, `cancelLabel`, `destructive` (the confirm button is a destructive one), `pending`, `onConfirm`, `onCancel`, `children`. While `pending` neither button works and Escape is ignored. `onCancel` is called for the cancel button and for Escape, never after a confirm: the caller sets `open` to false in `onCancel` and after the action is done, and that second close does not call `onCancel`. The texts are passed in already localized.
- `DataGrid` (function): A table for a list that the server pages, sorts and filters: sort buttons in the headers (`aria-sort`; a click replaces the sort, Shift adds a column, a third click removes it), a filter row (text, select or date and number range, each with a label), a columns menu, the open row `aria-selected`, and the empty and loading states. It holds no data and no address: the caller passes `columns`, `rows`, `sort` and `filters` and gets `onSortChange` and `onFiltersChange` back, then starts the list again from the first page. A column is sortable or filterable only if the caller says so, from `x-eolent-sortable` and `x-eolent-filterable` of the operation. Filter keys are the API's (`id`, `id[gte]`, `id[lte]`). A text filter is reported once, 300 ms after the last key (`filterDelay`); select and range filters are reported at once. Hiding a column in the columns menu also clears that column's filter and sort (through the same callbacks), so no filter stays applied without a visible control; the two callbacks come one after the other from the same render, so a caller that keeps both in the address applies them together (one `update`, or functional updates), or the second write can undo the first. `columns` and `rows` must be stable. Texts come in through `labels`. Roles and keyboard: it is a `Table` whose header cells are `<th scope="col">`; a sortable header holds a native button named by the header text (Enter and Space sort; Shift with a click adds the column) and carries `aria-sort` (`ascending`, `descending` or `none`; a column that cannot be sorted has none); each filter control is a native input or select named by `labels.filterBy`, `labels.from` or `labels.to`; the columns menu, shown when more than one column may be hidden, is a disclosure named by `labels.columns` holding one checkbox per hideable column named by its header; while `loading` with no rows the body shows a `Spinner` with `labels.loading`, and the table is `aria-busy`.
- `DataGridLabels` (type): The localized texts of a `DataGrid` (`filterBy`, `from`, `to`, `any`, `columns`, `loading`).
- `DataGridProps` (type): The props of `DataGrid`.
- `GridColumn` (type): One column of a `DataGrid`: `id` (the API's property), `header`, `cell`, and optionally `sortable`, `filter`, `hideable` and `className`.
- `GridFilter` (type): The filter control of a column: `text`, `select` with its options, or `range` of `date` or `number`.
- `GridFilters` (type): The filter values of a `DataGrid` by key; a missing or empty key is no filter.
- `GridSort` (type): One sorted column, `{ id, desc }`; the list is in priority order.
- `Dialog` (function): A modal dialog on the native `<dialog>` element, opened with `showModal()`: focus handling, Escape and the backdrop are the browser's, and the dialog is named by its `title`, which it shows as a level 2 heading. Props: `open`, `onClose`, `title`, `dismissible` (default true; false while a request runs, and then Escape is ignored) and `children`, which are rendered only while it is open. `onClose` is called when the user closes it (Escape, or a form with `method="dialog"` inside it), and the caller **must set `open` to false in it**: the component does not keep a state of its own, so a caller that ignores `onClose` is left with `open` true on a closed dialog. A close that the caller causes by setting `open` to false (after its action is done) does not call `onClose`.
- `EmptyState` (function): What a list shows when it has nothing: a sentence (the children) and, when the user may add the first record, the button for it (`action`). Props: `children`, `action`, `className`.
- `FormField` (function): A labelled form field: the label, the control (the child, which must have the `id` that `htmlFor` names), a help text and the error of the field. Props: `htmlFor`, `label`, `help`, `error`, `required`, `className`, `children`. The help has the id `${htmlFor}-help` and the error the id `${htmlFor}-error`; the caller links them to the control with `aria-describedby` and marks the control `aria-invalid` and `required`. The error is announced (`role="alert"`). `required` marks the label with an asterisk drawn by CSS, so the label's text, the control's accessible name, stays the name alone. Texts are passed in already localized.
- `Input` (function): A text input (`<input>`) in the kit's style; it takes the props of `<input>`. `aria-invalid="true"` shows it as invalid.
- `Label` (function): A form label (`<label>`, the props of `<label>`); `htmlFor` names the control.
- `LoadMore` (function): The "more" of a keyset-paged list. Props: `hasMore`, `loading`, `onMore`, `label`, `loadingLabel`. Nothing is rendered when `hasMore` is false; while `loading` it is a `Spinner` with `loadingLabel` (a status, no button); otherwise a button named `label` that calls `onMore`. The labels are passed in already localized.
- `Select` (function): A native `<select>` in the style of the kit: the options are its children (`<option>`), so the browser's own keyboard and screen reader support stay. It takes the props of `<select>`; `aria-invalid="true"` shows it as invalid.
- `Skeleton` (function): A placeholder block shown while content loads (`<div>`, the props of `<div>`). It is hidden from assistive technology (`aria-hidden`), so a page that loads also says so with a `Spinner`.
- `Spinner` (function): A spinner with an accessible label: `role="status"` whose only text is `label` (already localized, passed by the caller), with the moving part hidden from assistive technology. It takes the props of `<span>` except children: the label is its only content.
- `Table` (function): A table (`<table>`, the props of `<table>`), which scrolls sideways inside its own frame when it is wider than the page; its parts are `TableHeader`, `TableBody`, `TableRow`, `TableHead` and `TableCell`. Name it with `aria-label` or a caption when a page has more than one.
- `TableBody` (function): The body of a `Table` (`<tbody>`, the props of `<tbody>`).
- `TableCell` (function): A cell of a `TableRow` (`<td>`, the props of `<td>`).
- `TableHead` (function): A header cell of a `TableRow` (`<th>`, the props of `<th>`); a sorted column passes `aria-sort`.
- `TableHeader` (function): The head of a `Table` (`<thead>`, the props of `<thead>`).
- `TableRow` (function): A row of a `Table` (`<tr>`, the props of `<tr>`); `aria-selected="true"` marks the open record, and the default kit shows it.
- `Tabs` (function): Tabs: a controlled tab list with the roles and the keyboard behaviour of the ARIA pattern. Props: `tabs` (`{ id, label }` each), `value` (the selected id), `onValueChange`, `label` (the name of the tab list) and `children` (the panel). Only the selected tab is in the tab order (`tabindex` 0, the others -1); the arrow keys, Home and End move the focus to the next, the previous, the first or the last tab and select it (automatic activation, wrapping at the ends); a click selects. Only the selected tab names its panel (`aria-controls`), because only that panel is rendered (`role="tabpanel"`, labelled by its tab); the ids carry a prefix of their own so two tab lists on a page do not clash.
- `Textarea` (function): A multi-line text input (`<textarea>`) in the kit's style; it takes the props of `<textarea>`. `aria-invalid="true"` shows it as invalid.
- `alertVariants` (value): `alertVariants({ variant })` returns the classes of an `Alert` of that variant, for an element that must look like one.
- `badgeVariants` (value): `badgeVariants({ variant })` returns the classes of a `Badge` of that variant.
- `buttonVariants` (value): `buttonVariants({ variant, size })` returns the classes of a `Button`; a link that must look like a button uses them (`className={buttonVariants({ variant: "outline" })}`).
- `AlertProps` (type): The props of `Alert`: those of `<div>` and `variant`.
- `BadgeProps` (type): The props of `Badge`: those of `<span>` and `variant`.
- `ButtonProps` (type): The props of `Button`: those of `<button>`, `variant` and `size`.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
