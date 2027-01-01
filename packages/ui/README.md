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

### The scales

Screens use no styling classes of their own: layout, spacing, text and icons go through the parts below (`Page`, `Section`, `Standalone`, `Stack`, `Columns`, `Toolbar`, `Inline`, `Text`, `Heading`, `Code`, `ActionRow`, `TreeItem`, `Icon`, and for a record and its summary `DetailList`, `Detail`, `Aside`, `Panel`, `FieldAction` and `RowActions`), which name **steps**, not sizes (and `maxWidth` of `Input` and `Select`, a `ControlWidth`), and the frame of the application and what floats over a page go through the frame parts (`AppFrame`, `AppHeader`, `AppNav`, `AppMain`, `PopoverPanel`, `Listbox`, `ToastRegion`, `CornerActions` and their pieces), whose look is the implementation's own. An implementation maps each step to its own scale; the default kit maps each to the Tailwind class the screens used before the parts existed, so a converted screen looks the same.

| Scale          | Step   | Meant for                                                                              | Default kit        |
| -------------- | ------ | -------------------------------------------------------------------------------------- | ------------------ |
| `Gap`          | `xs`   | Things that belong together: a label and its value, an icon and its text.              | `gap-1` (0.25rem)  |
|                | `sm`   | A few small items in a row: badges, the buttons of a row, a line of a definition list. | `gap-2` (0.5rem)   |
|                | `md`   | The controls of a toolbar; the fields of a short group.                                | `gap-3` (0.75rem)  |
|                | `lg`   | The parts of a page body: a toolbar, the list, the fields of a form.                   | `gap-4` (1rem)     |
|                | `xl`   | Sections of a page; the columns of a record's long form.                               | `gap-6` (1.5rem)   |
| `Breakpoint`   | `sm`   | From a large phone up (two columns of fields, a row instead of a stack).               | `sm:` (40rem)      |
|                | `md`   | From a tablet up (the menu beside the page instead of a drawer).                       | `md:` (48rem)      |
|                | `lg`   | From a desktop up (a side column beside a record).                                     | `lg:` (64rem)      |
| `TextSize`     | `sm`   | Small print: a hint, a date, a count, a field's error.                                 | `text-xs`          |
|                | `base` | The text of a page: tables, forms, sentences.                                          | `text-sm`          |
|                | `lg`   | Emphasis inside the text: a total.                                                     | `text-base`        |
|                | `xl`   | A title: a page's or a section's.                                                      | `text-lg`          |
| `ControlWidth` | `xs`   | A filter control of a `Toolbar`, at most: a date, a short code.                        | `max-w-40` (10rem) |
|                | `sm`   | A choice of a few values, such as a status.                                            | `max-w-48` (12rem) |
|                | `md`   | A longer choice; a date and time.                                                      | `max-w-56` (14rem) |
|                | `lg`   | A search box.                                                                          | `max-w-xs` (20rem) |

How the steps were taken from the screens, and the table of the few values that were not on a scale and moved to a step, is in the repository (`docs/plans/design-system-scales.md`).

### The contract tests

The contract tests ship with the package as the entry point `@eolent/ui/contract`: `describeUiContract({ name, ui, stylesheet })` takes an implementation (`ui`, all exports of the package) and a function returning its `styles.css` as the browser gets it, renders each part and checks the roles, the labels, the keyboard and the focus, and fails when a token variable is missing in light or in dark. The default kit runs them in `src/contract.test.tsx`; an implementation runs them from a test file of its own against its own exports, with Vitest, `@testing-library/react`, `@testing-library/dom` and jsdom, which the implementation adds as development dependencies of its own (this package does not declare them, so they never reach an application):

```tsx
// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import { describeUiContract } from "@eolent/ui/contract";
import * as ui from "../src/index.ts";

describeUiContract({ name: "@example/eolent-ui", ui, stylesheet: () => readFile("dist/styles.css", "utf8") });
```

`ui` is typed as the default kit's exports, so a missing export or one with other props is a type error, while exports an implementation adds of its own are allowed. The implementation therefore has this package as a development dependency, at the version whose contract it implements. The guide "Bring your own design system" in the repository (`docs/design-system.md`) walks through the rest.

## API

### `@eolent/ui`

- `cn` (function): Joins class names and leaves out what is not a name (`false`, `null`, `undefined`). In the default kit a later Tailwind class overrides an earlier one of the same property (`cn("p-2", "p-4")` is `p-4`).
- `applyTheme` (function): `applyTheme(element, mode, prefersDark)` puts the `dark` class on the element (usually `document.documentElement`) when the mode resolves to dark and removes it otherwise, and returns what applies (`"light"` or `"dark"`). The dark values of the token variables are defined under that class.
- `resolveTheme` (function): `resolveTheme(mode, prefersDark)` returns the mode that applies now: `system` follows the browser's colour scheme (`prefersDark`), `light` and `dark` are themselves.
- `ThemeMode` (type): `"light" | "dark" | "system"`.
- `Alert` (function): A message block (`<div>`). Props: those of `<div>` and `variant`: `default` (information) or `destructive` (an error or a refusal). A destructive one has `role="alert"`, so assistive technology announces it; any other has `role="status"`; a `role` given by the caller wins. Its parts are `AlertTitle` and `AlertDescription`.
- `AlertDescription` (function): The body text of an `Alert` (`<div>`, the props of `<div>`). `action`: a control after the text, on the same line while it fits ("Copy" after a reference); `actionGap`: the space before it, a `Gap` step, `sm` unless given. An `action` of `undefined`, `null`, a boolean (what `condition && <Button />` leaves) or an empty string shows nothing, not an empty space; the same holds for `detail` and `meta` of `ListboxOption`.
- `AlertDescriptionProps` (type): The props of `AlertDescription`.
- `AlertActions` (function): The buttons of an `Alert` under its text, such as "Try again" (`<div>`, the props of `<div>`).
- `AlertTitle` (function): The title of an `Alert` (`<h5>`, the props of `<h5>`).
- `Badge` (function): A small label for a state or a count (`<span>`). Props: those of `<span>` and `variant`: `default` (neutral emphasis), `secondary` (quiet), `destructive` (failed, cancelled), `success` (done, active) or `outline` (a plain tag). It is text, not a control: it takes no focus.
- `Button` (function): A `<button>`, `type="button"` unless the caller passes `type="submit"` (so a button in a form does not submit it by accident). Props: those of `<button>`, `variant` and `size`. `variant`: `default` (the main action of a view; one per view), `secondary` (another action), `destructive` (removes or cannot be taken back), `outline` (a quieter action beside the main one), `ghost` (an action in a toolbar or a row, with no frame until hover). `size`: `default`, `sm` (in a table row or a dense toolbar), `xs` (inside a small message: a toast, a reference in an alert) or `lg`. A `disabled` button takes no click and no focus. The keyboard is the native one (Enter and Space press it).
- `Card` (function): A framed area of a page (`<div>`, the props of `<div>`); its parts are `CardHeader`, `CardTitle` and `CardContent`.
- `CardContent` (function): The body of a `Card` (`<div>`, the props of `<div>`).
- `CardHeader` (function): The head of a `Card`: the title and its actions (`<div>`, the props of `<div>`).
- `CardTitle` (function): The title of a card: a heading, level 3 unless the page says otherwise with `as`: the main card of a page passes `as="h1"` (the page's one `h1`), the card of a record that opens under it `as="h2"`. Props: those of a heading and `as` (`"h1"`, `"h2"` or `"h3"`).
- `CodeBlock` (function): A long text (a compose file, a payload, a log) the way a chat shows a snippet: a read-only preview of its first `previewLines` lines (default 12) in a box named by `label`, a button (`labels.expand`) that opens the whole text in a wide `Dialog` named by `title`, and a button (`labels.copy`, then `labels.copied` while the text is the one that was copied) that copies it. Props: `id`, `label`, `title`, `value`, `labels` (`expand`, `copy`, `copied`, `done`, already localized), optional `onChange` (the dialog's box is editable; the preview never is; without it the text is read-only everywhere) and `previewLines`. The copy button is left out where the browser has no clipboard.
- `CodeBlockLabels` (interface): The words of a `CodeBlock`: `expand`, `copy`, `copied` and `done`.
- `ConfirmDialog` (function): A question before something that cannot be taken back: what will happen (the children), a button to do it and one to leave it, in a `Dialog` named by `title`. Props: `open`, `title`, `confirmLabel`, `cancelLabel`, `destructive` (the confirm button is a destructive one), `pending`, `onConfirm`, `onCancel`, `children`. While `pending` neither button works and Escape is ignored. `onCancel` is called for the cancel button and for Escape, never after a confirm: the caller sets `open` to false in `onCancel` and after the action is done, and that second close does not call `onCancel`. The texts are passed in already localized.
- `DataGrid` (function): A table for a list that the server pages, sorts and filters: sort buttons in the headers (`aria-sort`; a click replaces the sort, Shift adds a column, a third click removes it), a filter row (text, select or date and number range, each with a label), a columns menu, the open row `aria-selected`, and the empty and loading states. It holds no data and no address: the caller passes `columns`, `rows`, `sort` and `filters` and gets `onSortChange` and `onFiltersChange` back, then starts the list again from the first page. A column is sortable or filterable only if the caller says so, from `x-eolent-sortable` and `x-eolent-filterable` of the operation. Filter keys are the API's (`id`, `id[gte]`, `id[lte]`). A text filter is reported once, 300 ms after the last key (`filterDelay`); select and range filters are reported at once. Hiding a column in the columns menu also clears that column's filter and sort (through the same callbacks), so no filter stays applied without a visible control; the two callbacks come one after the other from the same render, so a caller that keeps both in the address applies them together (one `update`, or functional updates), or the second write can undo the first. `columns` and `rows` must be stable. Texts come in through `labels`. Roles and keyboard: it is a `Table` whose header cells are `<th scope="col">`; a sortable header holds a native button named by the header text (Enter and Space sort; Shift with a click adds the column) and carries `aria-sort` (`ascending`, `descending` or `none`; a column that cannot be sorted has none); each filter control is a native input or select named by `labels.filterBy`, `labels.from` or `labels.to`; the columns menu, shown when more than one column may be hidden, is a disclosure named by `labels.columns` holding one checkbox per hideable column named by its header; while `loading` with no rows the body shows a `Spinner` with `labels.loading`, and the table is `aria-busy`.
- `DataGridLabels` (type): The localized texts of a `DataGrid` (`filterBy`, `from`, `to`, `any`, `columns`, `loading`).
- `DataGridProps` (type): The props of `DataGrid`. `onVisibleColumnsChange(ids)` is called with the columns shown, in order, when the grid appears and after every change in the columns menu; an implementation that does not call it makes an export hold every column.
- `GridColumn` (type): One column of a `DataGrid`: `id` (the API's property), `header`, `cell`, and optionally `sortable`, `filter`, `hideable`, `initiallyHidden` (starts hidden; a column whose filter is already set starts visible), `numeric` (header and cells aligned to the end), `className` and `value` (a `GridValue` for an export of the list; the grid never reads it).
- `GridFilter` (type): The filter control of a column: `text`, `select` with its options (and optionally `anyLabel`, the text of its empty first option, instead of `labels.any`), or `range` of `date`, `datetime` (date and time to the minute) or `number`, or `custom`: a control of the caller's own that `render` draws, such as a picker of a record.
- `GridFilterControl` (interface): What the `render` of a `custom` filter is given: `value` (empty for none), `label`, the name of the control for assistive technology, and `onChange`, to say a new value.
- `GridValue` (type): A value of a column for an export: a text, a number, a yes/no, `{ date }` (a calendar date) or `{ dateTime }` (a moment), as the API writes them.
- `GridFilters` (type): The filter values of a `DataGrid` by key; a missing or empty key is no filter.
- `GridSort` (type): One sorted column, `{ id, desc }`; the list is in priority order.
- `DialogFooter` (function): The buttons at the foot of a form in a `Dialog` (`<div>`, the props of `<div>`): they stay at the bottom of the dialog while a long form scrolls above them, across the dialog's whole width, the main action last. It keeps a space above it, so it does not cover the last lines of the form.
- `Dialog` (function): A modal dialog on the native `<dialog>` element, opened with `showModal()`: focus handling, Escape and the backdrop are the browser's, and the dialog is named by its `title`, which it shows as a level 2 heading. Props: `open`, `onClose`, `title`, `dismissible` (default true; false while a request runs, and then Escape is ignored), `wide` (a long text or a wide table: the dialog may be as wide as a large screen's content, not a form's width) and `children`, which are rendered only while it is open. `onClose` is called when the user closes it (Escape, or a form with `method="dialog"` inside it), and the caller **must set `open` to false in it**: the component does not keep a state of its own, so a caller that ignores `onClose` is left with `open` true on a closed dialog. A close that the caller causes by setting `open` to false (after its action is done) does not call `onClose`.
- `EmptyState` (function): What a list shows when it has nothing: a sentence (the children) and, when the user may add the first record, the button for it (`action`). Props: `children`, `action`, `className`.
- `FieldLabelsHidden` (function): Inside it the labels of `FormField` are read out and not shown: for fields under a column heading, such as the cells of a table of lines, where each label says the column and the row (_Quantity, line 3_). The fields keep their accessible names, errors and help. Props: `children`.
- `FormField` (function): A labelled form field: the label (its id is `${htmlFor}-label`, so a value that is not a control, such as a read-only field shown as text, names itself with `aria-labelledby`), the control (the child, which must have the `id` that `htmlFor` names), a help text and the error of the field. Props: `htmlFor`, `label`, `help`, `error`, `required`, `wide` (inside a `Columns`, the field takes a whole row: a long text in a form of two columns), `className`, `children`. The help has the id `${htmlFor}-help` and the error the id `${htmlFor}-error`; the caller links them to the control with `aria-describedby` and marks the control `aria-invalid` and `required`. The error is announced (`role="alert"`). `required` marks the label with an asterisk drawn by CSS, so the label's text, the control's accessible name, stays the name alone. Texts are passed in already localized.
- `Input` (function): A text input (`<input>`) in the kit's style; it takes the props of `<input>` and `numeric` (a box for a number: the digits are aligned to the end and of equal width, so a column of numbers lines up; give it `inputMode` too) and `maxWidth` (a `ControlWidth`: how wide the box may be at most, for a filter in a `Toolbar`). `aria-invalid="true"` shows it as invalid.
- `InputProps` (type): The props of `Input`.
- `Checkbox` (function): A checkbox (`<input type="checkbox">`) in the kit's style; it takes the props of `<input>` except `type`, which is always `checkbox`, and is labelled by a `Label` or a `FormField`. The keyboard is the native one (Space toggles it).
- `Choice` (function): One choice of a list of choices: the browser's plain checkbox with its label beside it (a `<label>` holding `<input type="checkbox">`, so the label names the box and a click on it ticks it). Props: those of `<input>` except `type` and `children` (they go to the input, `className` and `style` too: the row and the label take no props of their own), `label` (what the box chooses), `detail` (quiet text after the label, such as a description; not part of the box's name) and `level` (how many levels it is indented under the choice it belongs to; 0, the default, is not indented). Without a `detail` the label is the whole row, so a click anywhere on it ticks the box; with one (even `null`) the label and the detail share a row and only the label ticks it. The keyboard is the native one (Space toggles it).
- `ChoiceProps` (type): The props of `Choice`.
- `Fieldset` (function): A framed group of controls named by a caption (`<fieldset>` with `legend` as its `<legend>`, so it is a `group` named by it), such as the permissions of one module; the controls are under each other with the `xs` gap. Props: those of `<fieldset>`, `legend` and `children`.
- `FieldsetProps` (type): The props of `Fieldset`.
- `Link` (function): A link (`<a>`, the props of `<a>`). With a `variant` or a `size` of `Button` it looks like that button (the name of a record in a list row: `variant="ghost" size="sm"`) and is still a link: Enter follows it and it can be opened in a new tab. Without them it is a plain link of the surrounding text; with `inline` it is underlined, for a link inside a sentence or a message ("Open the print page").
- `LinkProps` (type): The props of `Link`: those of `<a>`, `variant`, `size` and `inline`.
- `Label` (function): A form label (`<label>`, the props of `<label>`); `htmlFor` names the control.
- `LoadMore` (function): The "more" of a keyset-paged list. Props: `hasMore`, `loading`, `onMore`, `label`, `loadingLabel`. Nothing is rendered when `hasMore` is false; while `loading` it is a `Spinner` with `loadingLabel` (a status, no button); otherwise a button named `label` that calls `onMore`. The labels are passed in already localized.
- `Select` (function): A native `<select>` in the style of the kit: the options are its children (`<option>`), so the browser's own keyboard and screen reader support stay. It takes the props of `<select>` and `maxWidth` (a `ControlWidth`, as for `Input`); `aria-invalid="true"` shows it as invalid.
- `SelectProps` (type): The props of `Select`.
- `Skeleton` (function): A placeholder block shown while content loads (`<div>`, the props of `<div>`). It is hidden from assistive technology (`aria-hidden`), so a page that loads also says so with a `Spinner`.
- `Spinner` (function): A spinner with an accessible label: `role="status"` whose only text is `label` (already localized, passed by the caller), with the moving part hidden from assistive technology. It takes the props of `<span>` except children: the label is its only content.
- `Table` (function): A table (`<table>`, the props of `<table>`), which scrolls sideways inside its own frame when it is wider than the page; its parts are `TableHeader`, `TableBody`, `TableRow`, `TableHead` and `TableCell`. Name it with `aria-label` or a caption when a page has more than one. Fields in cells (a table of lines) keep a usable width, and the list a field opens is not cut off by the table.
- `TableBody` (function): The body of a `Table` (`<tbody>`, the props of `<tbody>`).
- `TableCell` (function): A cell of a `TableRow` (`<td>`, the props of `<td>`). `actions`: the cell of the row's buttons (rename, deactivate), which are beside each other with the `sm` gap. `valign="top"`: the content at the top of the cell instead of its middle (a row of fields whose error texts make some cells taller); `numeric`: a number, aligned to the end with digits of equal width, so a column of amounts lines up; `nowrap`: the content stays on one line (a cell of buttons).
- `TableCellProps` (type): The props of `TableCell`: those of `<td>`, `actions`, `valign`, `numeric` and `nowrap`.
- `TableHead` (function): A header cell of a `TableRow` (`<th>`, the props of `<th>`); a sorted column passes `aria-sort`, a column of numbers `numeric`.
- `TableHeadProps` (type): The props of `TableHead`: those of `<th>` and `numeric`.
- `TableHeader` (function): The head of a `Table` (`<thead>`, the props of `<thead>`).
- `TableRow` (function): A row of a `Table` (`<tr>`, the props of `<tr>`); `aria-selected="true"` marks the open record, and the default kit shows it.
- `Tabs` (function): Tabs: a controlled tab list with the roles and the keyboard behaviour of the ARIA pattern. Props: `tabs` (`{ id, label }` each), `value` (the selected id), `onValueChange`, `label` (the name of the tab list) and `children` (the panel). Only the selected tab is in the tab order (`tabindex` 0, the others -1); the arrow keys, Home and End move the focus to the next, the previous, the first or the last tab and select it (automatic activation, wrapping at the ends); a click selects. Only the selected tab names its panel (`aria-controls`), because only that panel is rendered (`role="tabpanel"`, labelled by its tab); the ids carry a prefix of their own so two tab lists on a page do not clash.
- `Textarea` (function): A multi-line text input (`<textarea>`) in the kit's style; it takes the props of `<textarea>` and `mono` (a box for a code, a key or a token pasted in: a small fixed-width font and at least six lines of room; `rows` makes it taller). `aria-invalid="true"` shows it as invalid.
- `TextareaProps` (type): The props of `Textarea`.
- `alertVariants` (value): `alertVariants({ variant })` returns the classes of an `Alert` of that variant, for an element that must look like one.
- `badgeVariants` (value): `badgeVariants({ variant })` returns the classes of a `Badge` of that variant.
- `buttonVariants` (value): `buttonVariants({ variant, size })` returns the classes of a `Button`; a link that must look like a button uses them (`className={buttonVariants({ variant: "outline" })}`).
- `AlertProps` (type): The props of `Alert`: those of `<div>` and `variant`.
- `BadgeProps` (type): The props of `Badge`: those of `<span>` and `variant`.
- `ButtonProps` (type): The props of `Button`: those of `<button>`, `variant` and `size`.
- `Page` (function): A page of a module: `title` as the page's one `h1` (a page has exactly one, so nothing else on it is an `h1`), the page's own `actions` beside it, the body (the children: its toolbar, list or form) and `detail`, what opens under the page's main area (the `Section` of the open record). Props: those of `<div>` (the root) except `title`, and `title`, `actions`, `detail`, `children` and `gap` (the gap between the parts of the body, `lg` unless given). The default kit draws the main area as a card.
- `PageProps` (type): The props of `Page`.
- `Standalone` (function): Content shown alone in the window, outside the `AppFrame`: the sign-in page, the spinner while the application starts, the controls above them (`<div>`, the props of `<div>`). `narrow`: as wide as a form at most and centred, the children under each other with the `lg` gap (a sign-in page holds a `Page` in it); left out, the whole width. `padding`: the room around it on every side, a `Gap` step or `none`, `xl` unless given.
- `StandaloneProps` (type): The props of `Standalone`.
- `Section` (function): A framed part of a page with its own title (`<section>`, named by its heading through `aria-labelledby`, so it is a region), such as the record that opens under a list. Props: those of `<section>` except `title`, and `title`, `level` (the heading's level: 2, the default, or 3 for a section inside one), `actions` (beside the title), `children`, `gap` (the gap between the parts of the body, `lg` unless given) and `footer` (a row under the body across the whole section, set apart by a line, that stays at the bottom of the window while a long section scrolls above it: the actions on the whole record, such as confirm, delete and print; its children are under each other with the `md` gap).
- `SectionProps` (type): The props of `Section`.
- `Stack` (function): Children under each other, or beside each other, with a gap of the scale between them (`<div>`, or a list with `as`: `ul` or `ol`, whose children are then `<li>`s). Props: those of `<div>`, `as`, `direction` (`vertical`, the default, or `horizontal`), `gap` (a `Gap`, `lg` unless given), `rowGap` (the gap between wrapped rows when it differs; it holds at every width, also where `gap` changes), `align` (`start`, `center`, `end`, `stretch`, `baseline`: across the direction), `justify` (`start`, `center`, `end`, `between`: along it), `wrap` and `separated` (set apart from what is above it by a line, with the `lg` space under the line: the part of a record that removes it, under its form). `direction`, `gap`, `align` and `justify` are `Responsive`: `direction={{ base: "vertical", sm: "horizontal" }}` is a stack on a phone and a row from `sm` up; a `direction` without `base` is vertical below its first breakpoint.
- `StackProps` (type): The props of `Stack`.
- `Inline` (function): Short content in a line, such as a badge beside a name (`<span>`, so it may sit inside a paragraph or a cell); the children are centred on the line unless `align` says otherwise. Props: those of `<span>` and `gap` (`sm` unless given), `rowGap`, `align`, `justify`, `wrap`, as for `Stack`.
- `InlineProps` (type): The props of `Inline`.
- `Columns` (function): Children in columns that change with the width of the screen (`<div>`), filled row by row, each child one cell; one column below the first breakpoint given. Props: those of `<div>`, `columns` (1 to 6 columns of equal width, `Responsive`: `{ sm: 2 }` is the long form of a record), `aside` (a `Breakpoint` from which there are two columns, the content and a narrow side column such as a summary beside a record; below it one column, which a wide child such as a table that scrolls in its own frame does not widen beyond the page; giving it with `columns` is a type error), `gap` (`lg` unless given), `rowGap` and `align` (how the cells of a row line up when they differ in height: `stretch`, the default, `start`, `center`, `end` or `baseline`; `Responsive`). Not the data grid: a table of records is a `DataGrid` or a `Table`.
- `Aside` (function): The narrow side column of a `Columns aside`, such as the totals beside an invoice (`<aside>`, the props of `<aside>`). `sticky` (a `Breakpoint`, the one of its `Columns`): from there up it stays in view at the top of the window while the content beside it scrolls; below it, it follows the content.
- `AsideProps` (type): The props of `Aside`.
- `Panel` (function): A quiet framed box inside a section that sums something up, such as the totals of an invoice (`<section>`, the props of `<section>`; name it with `aria-label`, or with its heading through `aria-labelledby`). Its children are under each other with the `sm` gap.
- `RowActions` (function): The buttons of a row of a table, such as Edit and Remove (`<span>`, the props of `<span>`): beside each other with the `sm` gap in the flow of the cell's text, so in a narrow cell (a table on a phone) each wraps onto a line of its own instead of widening the table.
- `FieldAction` (function): The button of a form whose fields stand in `Columns`, such as the entry row under a list of lines (`<div>`, one cell of the columns, the props of `<div>`): the button sits at the end of its cell, and from `inRowFrom` (a `Breakpoint`: where the fields stand in one row with it) up it moves down to the line of the fields' controls, under their labels.
- `FieldActionProps` (type): The props of `FieldAction`.
- `ColumnsProps` (type): The props of `Columns`.
- `DetailList` (function): The read-only fields of a record (`<dl>`), each a `Detail`, in columns that change with the width of the screen, filled row by row. Props: those of `<dl>`, `columns` (as for `Columns`: 1 to 6, `Responsive`, one column below the first breakpoint given), `gap` (`lg` unless given), `rowGap`, `size` (a `TextSize` for the whole list: a `plain`, `row` or `total` `Detail` takes the size of what surrounds it) and `note` (a line under the fields, such as a badge for a flag of the record: it follows the `<dl>`, which holds only terms and definitions, one row gap below it, and the two are then wrapped in a `<div>`; the props still go to the `<dl>`). Not for editing: a form's fields are `FormField`s.
- `DetailListProps` (type): The props of `DetailList`.
- `Detail` (function): One field of a `DetailList`: its name (`label`, the `<dt>`) and its value (the children, the `<dd>`), in a `<div>` that takes the props of `<div>`, as `look` (a `DetailLook`, `field` unless given) says: `field`, a small label in capitals above the value, where a long value without spaces, such as an id, breaks anywhere instead of widening the page; `plain`, a quiet label above the value; `row`, the quiet label at the start of a line and the value at its end (a line of a summary, such as a subtotal); `total`, a `row` in bold set apart by a line above it (the sum of a summary). With `wide` it takes the whole row of its `DetailList` (a long text, a note), as a `wide` `FormField` does in `Columns`.
- `DetailLook` (type): `"field" | "plain" | "row" | "total"`.
- `DetailProps` (type): The props of `Detail`.
- `Toolbar` (function): A row of controls above a list (its search box and filters) or under a form (its buttons): they wrap onto a new row on a narrow screen and line up at their bottom edge (`<div>`, the props of `<div>`). When the row holds a `FormField`, they line up by the control instead: every field's label on one line, every control (and every button or bare control beside the fields) on the next, and a field's help or error text below its control, so a help text never lifts its field's label above the others. A label in such a row stays on one line (keep it short). The toolbar finds a field by the `FormField` part, so a field drawn with another wrapper lines up at the bottom as before. The alignment is a matter of the look: the contract tests check the order and the links of label, control and help, and the screenshots check the look. It is not an ARIA toolbar: Tab moves through its controls, the arrow keys do not; name it with `aria-label` when a page has more than one.
- `Text` (function): Text in a size, a weight and a tone of the contract (`<p>`, or `<span>` or `<div>` with `as`). Props: those of `<p>`, `as`, `size` (a `TextSize`), `weight` (a `TextWeight`), `tone` (a `TextTone`), `mono` (a fixed-width font, for an identifier or a code), `truncate` (one line, cut with an ellipsis), `caps` (capitals spaced a little, for a small label before or above a value, such as a kind) and `italic` (slanted, for a stand-in where a value is not there yet, such as a draft's missing number). What is left out comes from the surrounding text.
- `TextProps` (type): The props of `Text`.
- `Heading` (function): A heading of a part of a page, `<h1>` to `<h6>` by `level` (required): the level is its place in the outline, separate from its size, so a small heading deep in a form is still an `h3` or `h4`. Props: those of a heading, `level`, `size` (`base` unless given), `weight` (`medium` unless given), `tone`, `mono`, `truncate`, `caps`, `italic`. A page's `h1` is its `Page` title, so screens use levels 2 and down.
- `HeadingProps` (type): The props of `Heading`.
- `Code` (function): An identifier, a code or a path in a fixed-width font (`<code>`). Props: those of `<code>`, `size` (a `TextSize`; left out, the size of what surrounds it) and `boxed` (set apart on a quiet background with a little room around it, for a value a person reads out or copies, such as a tenant id; left out, plain code in the line).
- `CodeProps` (type): The props of `Code`.
- `ActionRow` (function): An action with a sentence that says what it does, so that two actions under each other (deactivate, erase) are not mistaken for each other (`<div>`): the sentence (`help`, quiet text of the page's size) and the one control (the children) under each other on a phone, side by side from the `sm` breakpoint up with the control at the end, which a long sentence never squeezes. The control gets `aria-describedby` pointing to the sentence, so assistive technology reads the sentence with it. Props: those of `<div>` except `children`, `help` and `children` (one button or link).
- `ActionRowProps` (type): The props of `ActionRow`.
- `TreeItem` (function): An entry of a tree shown as an indented list, such as who reports to whom (`<li>`, a child of a `Stack as="ul"` that names the list with `aria-label`): `level` (0, the default, is the top level) indents it under the entry it belongs to. Its text is the text of a page (`base`); a name in it is `Text as="span" weight="medium"`, quiet detail `Text as="span" tone="muted"`. It is a plain list item, not an ARIA tree: it has no keyboard of its own. Props: those of `<li>` and `level`.
- `TreeItemProps` (type): The props of `TreeItem`.
- `AppFrame` (function): The frame of an application: the whole window, holding the skip link, the header, the body and what floats over them (`<div>`, the props of `<div>`).
- `SkipLink` (function): A link that is invisible until it takes the focus, to jump over the header and the menu to the page (`<a>`, the props of `<a>`, usually `href="#main"`). It is the first thing Tab reaches.
- `AppHeader` (function): The header bar of the application (`<header>`, so a `banner`). Props: those of `<header>` except `title` and `children`, and `menuButton` (an `AppNavToggle`, at the start), `title` (the product name), `subtitle` (a second name such as the tenant's: quiet, cut when it does not fit, its full text its tooltip, left out on a phone) and `actions` (the controls at the end: "Go to", "+ Create", the person's menu; they wrap onto a new row when the bar is narrow).
- `AppHeaderProps` (type): The props of `AppHeader`.
- `AppNavToggle` (function): The button that opens and closes the menu where the menu is a drawer, below the `md` breakpoint; from there up the menu is always shown and the button is not. A `Button` (its props except `variant` and `size`); the caller gives it `aria-expanded` and `aria-controls`.
- `AppBody` (function): The part of the frame under the header: the menu beside the page, filling the rest of the window (`<div>`, the props of `<div>`).
- `AppNav` (function): The application's menu (`<nav>`, the props of `<nav>`; name it with `aria-label`). From the `md` breakpoint up it is beside the page; below it, it is hidden, or a drawer over the page while `open`, with a backdrop that covers the page and calls `onClose` when clicked. Focus, Escape and making the page `inert` while the drawer is open are the caller's.
- `AppNavProps` (type): The props of `AppNav`.
- `AppNavNote` (function): A short line at the top of the menu that shows only while the menu is a drawer, such as who is signed in (`<p>`, the props of `<p>`).
- `AppNavGroup` (function): A group of menu entries (`<div>` holding a `<ul>`). With `label` it is a `group` named by that label, shown above its entries; without one (the entries that belong to no group, which come first) it has no name. The children are `AppNavLink`s.
- `AppNavGroupProps` (type): The props of `AppNavGroup`.
- `AppNavLink` (function): An entry of the menu: a list item holding a real link (`<li><a>`; the props go to the `<a>`), so it can be opened in a new tab while the caller navigates on a plain click. `current` marks the page shown now (`aria-current="page"`, and the default kit shows it).
- `AppNavLinkProps` (type): The props of `AppNavLink`.
- `AppMain` (function): The page's area of the frame (`<main>`, the props of `<main>`; usually `id="main"` and `tabIndex={-1}`, so the skip link and a move to a page can give it the focus, which it does not draw).
- `Kbd` (function): A keyboard shortcut shown beside the label of a control (`<kbd>`, the props of `<kbd>`); the default kit shows it from the `sm` breakpoint up only. Give the control the shortcut with `aria-keyshortcuts` too.
- `UserButton` (function): The button of the signed-in person in the header: an avatar with `initials` and the `name` (the name from the `sm` breakpoint up, cut when long). Both are hidden from assistive technology, so the button is named by its `aria-label` ("Menu of Ada Lovelace"), or by `name` when it has none. A `Button` (its props except `variant`, `size` and `children`).
- `UserButtonProps` (type): The props of `UserButton`.
- `Popover` (function): What a floating panel or list is placed against: the button that opens a `PopoverPanel`, or the field whose `Listbox` floats (`<div>`, the props of `<div>`; no look of its own).
- `PopoverPanel` (function): A panel that floats under its `Popover`, aligned to its end edge, over the page; its children are under each other with the `md` gap (`<div>`, the props of `<div>`). It is not a dialog: the caller gives it a role (`group`) and a name and closes it (Escape, a click outside, the focus leaving it).
- `PopoverSection` (function): A row of controls in a `PopoverPanel`, set apart from what is above it by a line; the controls wrap when they do not fit (`<div>`, the props of `<div>`).
- `Listbox` (function): A list to choose one entry from (`<ul role="listbox">`, the props of `<ul>`; name it with `aria-label`); a long list scrolls. `floating`: the list floats under its `Popover` (a combobox's matches), as wide as it; without it the list is in the flow (in a dialog). The keyboard is the caller's: a combobox keeps the focus in its field and points at the active option with `aria-activedescendant`.
- `ListboxProps` (type): The props of `Listbox`.
- `ListboxOption` (function): An entry of a `Listbox` (`<li role="option">`, the props of `<li>`): the label (the children), `detail` (quiet text after the label, such as a record's number) and `meta` (quiet text at the end of the row, such as a page's group). `active`: the option the keyboard or the mouse is on (the one Enter chooses), shown by the default kit; `selected`: the chosen option (`aria-selected="true"`, every other option has `"false"`).
- `ListboxOptionProps` (type): The props of `ListboxOption`.
- `CornerActions` (function): Controls that float over the page in the bottom end corner of the window, beside each other with the `sm` gap, such as a sample's switches of the language and the theme (`<div>`, the props of `<div>`).
- `ToastRegion` (function): Where the messages that confirm an action appear, over the page at the bottom of the window (`<div>`, the props of `<div>`; the caller makes it a live region with `aria-live="polite"`). The messages are `Toast`s, newest last.
- `Toast` (function): A short message in a `ToastRegion`: its text and its buttons (an action such as "Undo", and Close, each a `Button size="xs"`) in a row (`<div>`, the props of `<div>`). `tone`: `success` (the default: something was done), `info`, or `error` (something asked for was refused; set apart as a failure, and its caller gives it `role="alert"`).
- `ToastProps` (type): The props of `Toast`.
- `ControlWidth` (type): How wide a control may be at most: `"xs" | "sm" | "md" | "lg"` (see the scales above).
- `Gap` (type): A step of the spacing scale: `"xs" | "sm" | "md" | "lg" | "xl"` (see the scales above).
- `Breakpoint` (type): `"sm" | "md" | "lg"`: a large phone, a tablet and a desktop and up (see the scales above).
- `Responsive` (type): `Responsive<T>` is a value for every width (`T`) or an object of a value from no width up (`base`) and from each `Breakpoint` up (`sm`, `md`, `lg`); a width not given keeps the value of the one below it.
- `TextSize` (type): `"sm" | "base" | "lg" | "xl"`: small print, the text of a page, emphasis, a title (see the scales above).
- `TextWeight` (type): `"normal" | "medium" | "semibold"`.
- `TextTone` (type): `"default" | "muted" | "destructive"`: the text colour, secondary text (a hint, a date, a count), an error.
- `Icon` (function): An icon named by `name` (an `IconName`), drawn in the current text colour, sized to sit in a line of text (the default kit: 1rem). Decorative by default: hidden from assistive technology (`aria-hidden="true"`) and never focusable, so a button that shows only an icon is named by its own `aria-label`. With `label` (already localized) it is an image named by it (`role="img"`, `aria-label`), for an icon that says something the text beside it does not. Props: those of `<svg>` except `children`, `name` and `label`. The default kit draws inline SVG; an implementation maps the names to its own icon set.
- `IconProps` (type): The props of `Icon`.
- `IconName` (type): The closed list of icon names: `add`, `edit`, `delete`, `search`, `close`, `menu`, `chevron-left`, `chevron-right`, `chevron-down`, `check`, `warning`, `info`, `user`, `sign-out`, `sun`, `moon`. Adding a name is a change of the contract, released with a changeset, so every implementation learns of it.
- `iconNames` (value): Every `IconName`, in the order above (for an implementation's tests and a page that shows them all).

### `@eolent/ui/contract`

The contract tests, for an implementation's own test file (see "The contract tests" above). Import it from a test file only: it imports Vitest and Testing Library when it loads, so application code that imports it fails. The calling package brings Vitest, `@testing-library/react`, `@testing-library/dom` and jsdom as development dependencies of its own.

- `describeUiContract` (function): `describeUiContract({ name, ui, stylesheet })` declares the contract tests of one implementation in the calling test file: `name` goes into the test titles, `ui` is every export of the implementation (`import * as ui from ...`), `stylesheet` returns its `styles.css` as the browser gets it (compiled by its own styling tool). The calling file needs a DOM (`// @vitest-environment jsdom`).
- `ContractOptions` (type): The options of `describeUiContract`.
- `UiImplementation` (type): What an implementation provides: every export of `@eolent/ui`, with the same types.
- `definedVariables` (function): `definedVariables(css)` returns the custom properties a stylesheet defines, `{ light, dark }`: light what `:root` or `html` defines, dark what a rule under the `.dark` class defines; a value inside `@media`, `@supports` or `@container` does not count, one inside `@layer` does.
- `colourTokens` (value): The colour token variables of the contract, each defined in light and in dark.
- `tokenVariables` (value): Every token variable of the contract: the colours and `--radius`.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
