# The scales of the contract and the rounding table (DS1b)

> Note (2026-12-11): `apps/erp-sample`, `packages/parties`, `packages/invoicing` and the `e2e:erp` runs named below were deleted from this repository (add-ons out of the kernel, step 6). The modules are in `eolent-parties-react` and `eolent-invoicing-react`, and their sample application in `eolent-erp-sample-react`. This plan is kept as written.

Part of plan DS1 (`design-system-seam.md`, decisions 2 and 6). This file is the **only source of moves** for the screen pull requests DS1c to DS1i: when a screen is converted to the parts of `@eolent/ui`, a value on a scale is written as its step, and a value that is not on a scale is moved to the step this table gives. A screen pull request cites the rows it applies and adds none of its own; a value the table missed is added here by its own small pull request first.

## How it was counted

On 2026-12-06, on `main` after DS1a: every string in the TypeScript sources of `packages/*/src` (except `packages/ui`), `packages/web/template/src` and `apps/*/src`, test files and test helpers excluded (96 files, 317 `className=` uses), split into classes. Classes in strings that are not on a `className` (a variable that is passed to one) are counted too. A class with a breakpoint prefix (`sm:gap-6`) counts for its value and for its breakpoint.

## The spacing scale (gaps, padding, margins)

| Value (Tailwind) | Size     | Uses | of which gap / padding / margin | Step                  |
| ---------------- | -------- | ---: | ------------------------------- | --------------------- |
| `1`              | 0.25rem  |   19 | 11 / 5 / 3                      | `xs`                  |
| `1.5`            | 0.375rem |    4 | 3 / 1 / 0                       | moved, rows S1 and S2 |
| `2`              | 0.5rem   |   48 | 30 / 12 / 6                     | `sm`                  |
| `3`              | 0.75rem  |   48 | 30 / 15 / 3                     | `md`                  |
| `4`              | 1rem     |   66 | 57 / 5 / 4                      | `lg`                  |
| `6`              | 1.5rem   |   30 | 24 / 4 / 2                      | `xl`                  |
| `8`              | 2rem     |    9 | 0 / 9 / 0                       | moved, row S3         |

The five most used values are the five steps. What each step is meant for is in the `@eolent/ui` README (`Gap`). The two negative margins of the shell's sticky form footer (`-mx-6 -mb-6`) are the `xl` step pulled outwards and need no move. Positions (`top-4`, `right-4`, `inset-x-3`), widths and heights (`max-w-xl`, `h-5`) are not spacing and are not on the scale.

## Breakpoints

| Prefix | Uses | Step          |
| ------ | ---: | ------------- |
| `sm:`  |   25 | `sm`          |
| `md:`  |   11 | `md`          |
| `lg:`  |    4 | `lg`          |
| `xl:`  |    2 | moved, row B1 |

## Text sizes

| Class (Tailwind) | Size     |                                                                                             Uses | Step          |
| ---------------- | -------- | -----------------------------------------------------------------------------------------------: | ------------- |
| `text-[10px]`    | 0.625rem |                                                                                                2 | moved, row T1 |
| `text-xs`        | 0.75rem  |                                                                                               16 | `sm`          |
| `text-sm`        | 0.875rem |                                                                                               52 | `base`        |
| `text-base`      | 1rem     |                                                                                                1 | `lg`          |
| `text-lg`        | 1.125rem | 0 in the screens; it is the `CardTitle` of every page, which is in `packages/ui` and not counted | `xl`          |

The text of a page is `text-sm`, so that is the `base` step: the steps are names of the contract, not Tailwind's, and the default kit maps each to the class the screens wrote. Weights used: `font-medium` 16, `font-semibold` 2, `font-normal` 1 (the three `TextWeight` values); `font-mono` 2 (`Text mono`); tones `text-muted-foreground` 43 and `text-destructive` 3 (`muted`, `destructive`).

## Columns

`grid-cols-2` (4), `sm:grid-cols-2` (2), `md:grid-cols-2` (1), `md:grid-cols-3` (1) are `Columns` counts. `lg:grid-cols-[minmax(0,1fr)_17rem]` (the invoice with its totals beside it) is `Columns aside="lg"`, no move. The one weighted template, the line editor's row, is moved by row C1.

## Control widths

Added in DS1d (the identity screens), counted on 2026-12-07 over the same folders: a filter of a list's toolbar is capped so that it does not take the whole row, with one of four widths. They are the steps of `ControlWidth` (the `maxWidth` of `Input` and `Select`), so nothing moves. Other widths (`max-w-xl` of the samples' sign-in page, the widths inside the kit's own parts) are not controls of a toolbar and are not on this scale.

| Class (Tailwind) | Size  | Uses | Step |
| ---------------- | ----- | ---: | ---- |
| `max-w-40`       | 10rem |    5 | `xs` |
| `max-w-48`       | 12rem |    6 | `sm` |
| `max-w-56`       | 14rem |    3 | `md` |
| `max-w-xs`       | 20rem |    4 | `lg` |

## Code

Added in DS1e (the tenants screens): the one boxed identifier (`rounded bg-muted px-2 py-1 text-sm` on the tenant id) is `Code size="base" boxed`, and a plain `<code>` with or without a text size (the audit screens) is `Code` with or without `size`. The box is the default kit's own look of `boxed`, not a step of a scale, so nothing moves and no rounding row applies.

## Record details

Added in DS1f (the audit screens): the fields of an audit entry are a `DetailList` (`grid gap-3 sm:grid-cols-2` = `columns={{ sm: 2 }} gap="md"`) of `Detail`s, whose label is the small capitals the screen wrote (`text-xs uppercase tracking-wide text-muted-foreground`) above a value that breaks anywhere (`break-all text-sm`). The capitals are `caps` of `Text` where they stand alone (the kind of an actor). Every value is a step the scales above already have, so nothing moves and no rounding row applies.

## Icons

The screens draw **no** icon today: there is no `<svg>` in the folders above, and the only symbol is the `+` inside the text "+ Create" (a message). The sort arrows of `DataGrid` are inside `@eolent/ui` and stay its own. So `IconName` is the list decision 2 expected, one name for each control that has a text label today and may take an icon (the phone menu toggle, the toast's Close, the palette's search, the person's menu, Sign out, the theme switch of the samples, row actions, alerts); a screen pull request that adds an icon beside or instead of a label shows the change in its screenshots.

## The rounding table

A value not on a scale goes to the nearest step; a tie goes to the smaller step. The one exception is row C1, a design decision rather than a rounding (see the paragraphs under the table). Eighteen places in seventeen lines, six rows:

| Row | Value                                                                                             | Step it moves to (default kit)                                                                                                 | Change                                                                  | Where                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | gap `1.5` (0.375rem)                                                                              | `xs` (`gap-1`, 0.25rem); a tie between 0.25 and 0.5rem, so the smaller                                                         | 2px less                                                                | `apps/sample/src/modules.tsx:121`, `packages/invoicing/src/invoices.tsx:167`, `packages/invoicing/src/invoices.tsx:179`                                  |
| S2  | padding `py-1.5` (0.375rem)                                                                       | `xs` (`py-1`)                                                                                                                  | 2px less, top and bottom                                                | `packages/shell/src/forms.tsx:490` (an option of the picker's list)                                                                                      |
| S3  | padding `p-8` (2rem)                                                                              | `xl` (`p-6`, 1.5rem)                                                                                                           | 8px less on each side                                                   | `apps/sample/src/App.tsx:95`, `:255`, `:271`; `apps/erp-sample/src/App.tsx:121`, `:306`, `:324`; `packages/web/template/src/App.tsx:110`, `:180`, `:364` |
| T1  | `text-[10px]` (0.625rem)                                                                          | `sm` (`text-xs`, 0.75rem)                                                                                                      | 2px larger                                                              | `packages/shell/src/shell.tsx:298` (the palette's shortcut), `packages/shell/src/user-menu.tsx:89` (the avatar's initial)                                |
| B1  | breakpoint `xl:` (80rem)                                                                          | `lg` (64rem)                                                                                                                   | the layout changes from 1024px wide instead of 1280px                   | `packages/invoicing/src/invoice-editor.tsx:589`, `:598`                                                                                                  |
| C1  | `xl:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)_minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto]` | `Columns columns={{ md: 2, lg: 3 }}`: three equal columns from `lg` by row B1, so the five fields and the button take two rows | the fields of a new invoice line get equal widths, in two rows of three | `packages/invoicing/src/invoice-editor.tsx:589`                                                                                                          |

Rows S2 and T1 are not applied (decided in DS1c-1): the three places became parts of the kit whose look is the implementation's own, not a step a screen names: the picker's list is `Listbox floating` (its options keep `py-1.5`), the palette's shortcut is `Kbd` and the avatar's initial is inside `UserButton` (both keep `text-[10px]`). Like `CardTitle` or `Badge`, such a part has sizes of its own that no scale holds, so nothing moves; a screen still names only steps.

Rows B1 and C1 apply to the same line and are the largest move, and C1 is a design decision as much as a rounding: equal widths replace widths that were chosen for the fields, because `Columns` has equal columns only. Like every row, it changes nothing until a screen pull request (DS1h) applies it: DS1h shows it in its screenshots. A screen pull request does not choose another step itself; a value the table missed is added to the table by its own small pull request first, as the seam plan's DS1b step requires.

C1 is the one exception to the rounding rule above: it is a design decision, not a rounding, and no other row can be changed that way. It was left open in this table for one case only: as first written (in DS1b), the paragraph above said that if six equal columns from 1024px were too tight, DS1h would change the row in a pull request of its own first. C1 was never a value on a scale (no count of equal columns is the nearest to a weighted template). C1 first gave six equal columns (`{ md: 2, lg: 6 }`, the one row the weighted template made). DS1h rendered it before applying it, beside the totals column the invoice has from `lg` up: at 1152px wide each field was about 79px (the product select showed only its arrow) and the "Add a line" button ran over the cell of the VAT rate; at 1024px a cell would be about 58px. That is too tight, so the row now gives three equal columns (`{ md: 2, lg: 3 }`): at 1024px each field is about 127px, at 1280px about 212px, and the button stands in the second row on the line of the fields' controls. The entry row is no longer one row like the last row of a grid on a wide window; a weighted template is not a step of `Columns`, so a single row would need a part of its own, which no screen needs today. The DS1h pull request shows the entry row at 1152px in its `invoices-record-*-mid` images and at 1280px in `invoices-record-*-wide`; the figures above were measured on the same renderer (the Playwright container) at 1024, 1152 and 1280px.

## The web template and the samples (DS1i)

Row S3 is applied in all its places except `apps/erp-sample`, which is a frozen copy since the add-ons left the kernel (the add-on repositories convert their own copy of it): the sign-in pages and the spinners of `apps/sample` and the web template are a `Standalone`, whose padding is a step (`xl` unless given), so `p-8` became `p-6` and these pages move 8px inward on each side (the before and after images are in the pull request). The column of the sign-in page (`mx-auto max-w-xl`) is `Standalone narrow`, the kit's own width like the widths inside its parts.

The place of row S1 in `apps/sample/src/modules.tsx` (a label above its input, `flex flex-col gap-1.5`) became a `FormField`, which draws exactly that: the gap between a field's label and its control is the kit's own, as in every form, so it is not a step a screen names and nothing moves there.
