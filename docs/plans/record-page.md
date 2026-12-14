# Plan: one standard record section (L2)

Status: proposed. Adds a `RecordSection` to `@eolent/shell`: the open record of a list page, shown as readable fields, edited in place with the same field description, with its actions and its related parts in fixed places. The companion of the list page plan (`list-page.md`, L1), which fixes what is above it. Builds on the form helpers of `@eolent/shell/forms`, `DetailList` and `Detail` of the `@eolent/ui` contract (`design-system-seam.md`) and rule 9 of `AGENTS.md` (every record has its own address).

## Why

A record that opens under a list is shown four different ways today:

- **an always-editable form** (the users detail, the generated screens of an entity with an update): every field is an input from the start, so reading a record means reading input boxes, and a stray key press makes the page "unsaved";
- **a disabled form as the read view** (the generated screens of an entity without an update): greyed-out inputs, hard to read, and a screen reader announces every value as a dimmed control;
- **`DetailList` with `Detail`** (audit, jobs, webhooks): readable, but each screen picks its own columns, order, empty values and date format;
- **a bare `<dl>`** (a screen built outside this repository, the environment detail of eolent-branchyard): the kit's look does not reach plain elements, so every label and every value stacks in one column at the same size and weight, and it is not possible to see which value belongs to which field. Empty values (a note that was never written, a destroy time that has not happened) are blank lines, and a date-time is shown as a date only.

The same screen also showed the record's state as _Degraded_ in the list row and _Running_ in the open record: both read the same property, loaded at different times, and only the open record was reloaded.

As with the list page, the parts exist (`DetailList`, `Detail`, `Fields`, `useChange`, `StaleNotice`, `useUnsavedChanges`, `ifMatch`). What is missing is one composition, a field description that serves the read view and the form together, and a rule that keeps a screen from falling back to plain elements.

## Decisions (proposed here, change by editing this file)

1. **`RecordSection` in `@eolent/shell`, drawn only with the `@eolent/ui` contract.** It goes in the `detail` of a `Page` (or of a `ListPage`, L1), is an `h2` region named by its title, and adds no part to the contract, so a design system that replaces `@eolent/ui` gets it for free. **The state badge reads the same property as the list's state column**: the section is given the name of that property (`stateField`), not a value of its own, so the badge and the row show one value from one record.
2. **A fixed layout, top to bottom:** the header (the record's name, its state as a badge beside it, then the actions); the fields; the related parts. **Actions** in the header in a fixed order: the record's own actions (_Deploy_, _Run now_), then _Edit_, then a destructive action set apart and in the destructive variant (_Destroy_, _Remove_; it asks first, or offers _Undo_ in the toast), then _Close_ last. _Reload_ is not a button of every record: the section reloads after each change it makes, and a record whose state moves on its own (a deployment, a job run) is read again on a timer while it is in a state the screen marks as moving, as the jobs screen does.
3. **Read first, edit on request.** The section opens as a read view. _Edit_ (shown only with the update permission) turns the same fields into a form in place: inputs where the field may be changed, the value still shown as text where it may not, _Save_ and _Cancel_ at the foot (`FormActions`). The form sends a merge patch of the changed fields with `If-Match`, shows `StaleNotice` on a 412, maps the backend's field errors to the fields, and guards a move away with `useUnsavedChanges`. **On a 412 the form keeps what the user typed**: only `StaleNotice` appears, the record is not reloaded under the open form, and the user chooses to reload (which discards the edits, after asking) or to copy their values first. _Save_ or _Cancel_ returns to the read view. An entity without an update has no _Edit_ and never shows an input. This replaces both the always-editable form and the disabled form.
4. **One field description for both views.** The existing `FieldSpec` of `@eolent/shell/forms` gains what the read view needs:
   - `readOnly`: shown in both views, never an input;
   - `formOnly`: an input of the form that the read view does not show (a field that only matters while editing);
   - `secret`: never shown back, as the settings and webhooks screens already require. The read view shows only whether it is set, read from the boolean the record sends beside it (`setField` names it, such as `hasSecret`; the backend never returns the value itself); a record without that flag shows _Not set_, never a value. The form's input starts empty every time (`autocomplete="new-password"`), an empty value is not sent, and the value is not kept in the loaded record's state, in an attribute or in the address. L2b tests this with a typed marker, as the settings tests do;
   - a `display` kind: `text`, `date`, `datetime`, `number`, `money`, `boolean`, `badge`, `code` (an id with a copy button), `link` (an http or https address), `record` (a reference shown as a `RecordLink` to its own page);
   - for `money`, where its currency comes from: `currencyField` (the name of the field holding the ISO 4217 code, the usual case) or `currency` (a fixed code); the `FieldSpec` type makes a `money` field without one of them a compile error;
   - `wide` (takes the whole row, as in `Fields` today).

   The read view is a `DetailList` with `Detail look="field"` in the same columns as the form: `columns={{ sm: 2 }}` (one column below the small breakpoint, two from it up; `Fields` takes its own `columns={2}` for the same layout), in the order of the description.

5. **Values are formatted by the section, not by each screen.** A `date` stays on `useDate`, which formats the date part only and pins UTC on purpose (a date without a time must not move a day). A `datetime` gets a new `useDateTime`: `Intl.DateTimeFormat` with `dateStyle` and `timeStyle` in the user's culture and in the browser's time zone (the kit has no user time-zone setting; if one is added later, it becomes the source), and its `title` attribute holds the ISO value in UTC so the exact moment can be read. That is the date-only "State read at" of the screen above, fixed. numbers and money with their culture's separators, booleans as _Yes_ and _No_, an empty value as a dash that a screen reader reads as "not set" (`shell.record.empty`), never a blank line. A long value without spaces (an id, a commit hash) breaks rather than widens the page, as `Detail` already does. The copy button of a `code` value is shown only where the Clipboard API exists (it does not in an insecure context), as `ProblemAlert` already decides; without it the value stays selectable text.
6. **Related parts go under the fields, never inside them.** A related list or a summary of the record (the last deployment of an environment, the roles of a user) is a `Section level={3}` under the fields, or a tab when there are several (`Tabs`, as the users detail has). Each related part has its own loading and problem, so one failure does not hide the record.
7. **One reload for the page.** The section gets `onChanged` from its page and calls it after every change it makes and after each timed read in which the record changed (its `version`), so the list row and the open record never disagree. The timed read of decision 2 stops when the section unmounts, when another record opens, and when the record reaches a state that is not moving, and it is paused while the form is open, so a background read never replaces the record under an edit or resets the unsaved-changes guard; it resumes after _Save_ or _Cancel_. With `ListPage` (L1) this is its `reload`; a list that wants to refresh one row only can do so later without changing the section.
8. **Plain description lists and tables are refused in screens.** L2c adds a rule to the lint of the screen sources (the `contractOnlyFiles` of `eslint.config.js`) that refuses the JSX elements `dl`, `dt`, `dd`, `table`, `thead`, `tbody`, `tr`, `th` and `td`; a screen uses `DetailList` and `Detail`, `RecordSection`, or `DataGrid` and the `Table*` parts. No screen of the kit uses them today, so the rule costs nothing here. `tests/screen-styles.test.ts` holds the template and the golden files to the same rule as text. An application made from the web template has no lint configuration today, which is how the bare `<dl>` got in: the template gains a small `scripts/check-screens.mjs` (the same refusal, and the `className`/`style` rule of DS1i, over `src/`), run by its `test` script, so a generated application keeps the rules without adopting a whole ESLint setup.
9. **The kit's own screens move to it** (users, roles, tenants, audit, jobs, webhooks, the sample's widgets and gadgets), so they are the examples; a screen that cannot move says why in this file. **The generated detail is `RecordSection`** (the generator of `packages/web` writes the description with `readOnly` and `display` from the entity's fields, and the golden files change in the same pull request). **Agents are told** in AGENTS.md, the web template's AGENTS.md and, after a release, the plugin's skills, as L1 decision 9 does for the list.

## Steps

**L2a, `@eolent/shell/forms`: the read side of `FieldSpec`.** `readOnly`, `formOnly`, `secret`, `display`, `currencyField`/`currency`; `useDateTime` in `@eolent/shell`; a `RecordFields` read view (the `DetailList` of decision 4 with the formatting of decision 5); English and Czech `shell.record.*` texts (empty, yes, no, copy). Unit tests per display kind, culture and time zone, empty value read as "not set". README `## API` bullets, changeset.

**L2b, `@eolent/shell`: `RecordSection` and `useRecordSection`.** Header, state badge and actions order (decisions 1 and 2), read and edit in place (decision 3, with the 412 keeping the typed values) on the existing `useChange`, `ifMatch`, `StaleNotice` and `useUnsavedChanges`, the timed read for moving states and `onChanged` (decision 7), related parts (decision 6). Tests with the fake client: edit, cancel, save, a 412, field errors, leave with unsaved changes, a timed read that changes the version calls `onChanged`, the timer stops on unmount, on another record and in a state that is not moving and is paused while editing, no _Edit_ without the permission. First screen: the webhook subscriptions detail (a read view, an edit, a destructive action and a secret that must never be shown, so it proves the design).

**L2c, the screen rule (decision 8):** the lint rule here, the text rule in `tests/screen-styles.test.ts`, and `scripts/check-screens.mjs` in the web template with a test that it refuses a plain `<dl>`, accepts `DetailList`, and only lists and passes with `--report`.

**L2d, the platform screens, one pull request per package** (decision 9). Screenshot images change on purpose; the before and after images go in each pull request.

**L2e, the generated detail (`packages/web`)** and its golden files.

**L2f, the texts for agents**, here and in the web template; the plugin skill change is a pull request in `eolent-claude-plugin` after L2b is released.

**After a release:** eolent-branchyard runs `eolent web upgrade` (L1g, which moves its `@eolent/*` pins) and moves its environment and pull request details to `RecordSection` with the `update-screens` skill (in that repository), together with its list pages moving to `ListPage`.

## Existing applications

The same three ways as in the list page plan (`list-page.md`, "Existing applications"), with what L2 adds to each:

1. **On a bump of `@eolent/*`:** `RecordSection`, the read side of `FieldSpec`, `useDateTime`, and the platform screens' details once L2d moves them. The release notes list them beside L1's, and say that the generated detail of an entity without an update no longer renders a disabled form only for screens generated after the release.
2. **The application's own detail screens:** the `update-screens` skill of the `eolent` plugin (L1) also rewrites a hand-built detail (a `Section` with a bare `<dl>`, a `DetailList`, an always-editable form or a disabled form) to `RecordSection`: it writes the field description from the fields the screen shows (with `readOnly`, `display`, `secret` and the money currency where the record's type says so), moves the record's actions into the header in the order of decision 2, and keeps the screen's texts and tests. A detail that holds a secret is listed for a person to check rather than rewritten blind. An untouched generated detail can be written again with `eolent-web screens`, as in L1.
3. **The template's files:** `eolent-web upgrade` (L1g) brings the template's `scripts/check-screens.mjs` and its `test` script entry (decision 8) into an application. The check then fails the application's tests on every bare `<dl>` or `<table>` it still has, which is the list of screens left to move; until they are moved, the application can run the check in report mode (`--report`, it lists and passes) so that an upgrade is not blocked by a rewrite it has not done yet. The report mode is for the move only: the template's `test` script runs the check in its refusing mode.

If L2 is released before L1g is built, the check script and the texts for agents reach new applications only, and existing ones get them with the first `eolent-web upgrade`.

## Order with L1

L1 and L2 are independent and can be built in either order: `RecordSection` works in the `detail` of a plain `Page` today. L2's decision 7 uses `ListPage`'s `reload` once L1c exists and the page's own `list.reload` until then.

## Open points

- Whether the web template should rather ship a full ESLint configuration with the kit's screen rules (the one of this repository, published as a package) instead of the small check script of decision 8. The script is enough for the two rules; a lint setup would also bring the type-checked rules, at the cost of a heavier template.

- Whether a record with many fields should also get its own full page (`/things/:id` as a page of its own, not the section under the list). Rule 9 is met either way; this plan keeps the section and decides after L2d shows the longest records.
- Whether _Edit_ should edit one field in place (click a value) as well as the whole record. Not in this plan; the whole-record form is what every backend's update supports today (one `PATCH` with `If-Match`).
