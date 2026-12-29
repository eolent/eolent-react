# @eolent/shell

## 0.2.0-alpha.20

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.19

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.18

### Minor Changes

- Soft delete in the shell (hub ADR 0039): the `remove` action of a `RecordSection` takes `undo` (a toast with _Undo_ for a caller who may restore, no question first), `RecordSection` takes `notFound`, and `useSoftDeleteAccess`, `useDeletedScope`, `DeletedScopeFilter`, `useDeletedRows`, `DeletedRecordNotice` and `findDeleted` build the _Deleted_ view of a list, the _Restore_ and _Purge_ buttons of its rows and the notice of a deleted record opened by its address. The texts (`shell.deleted.*`) are in all twelve languages, the ten added in 0.2.0-alpha.16 included (machine drafts, unreviewed). Also: `intl-messageformat` 12.2.2.

## 0.2.0-alpha.17

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.16

### Minor Changes

- Languages plan, step L3: the plumbing for twelve languages. `@eolent/shell` exports `supportedCultures` (the hub's list, with each language's own name), `negotiateCulture` and `chooseCulture` (a browser's `pt-PT` finds `pt-BR`, `zh-CN` finds `zh-Hans`, `zh-TW` and `ru` find English, not Simplified Chinese), the `CulturePicker` and `loadShellMessages`. The message catalog takes a language as a function that loads it (`catalog.register("parties", { en, de: () => import("./messages.de.ts") })`) and `catalog.load(culture)` fetches it, so a first download carries one language; a language with no file shows English. The web template and the sample app pick the language with the picker, keep the choice in the browser and wire the texts through `loadShellMessages` and `catalog.load`.
- Languages plan, step L4: the shell and the Identity, Tenants, Audit, Jobs, Settings and Webhooks screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese (machine drafts, unreviewed). Each language is its own lazy file (`messages.de.ts`, `shell-messages.de.ts`, ...): the packages export `identityLanguages` and the like next to `identityMessages`, and an application registers `{ ...identityMessages, ...identityLanguages }`; `registerPlatformModule` takes both. The web template registers them and the sign-in form has its two texts in all twelve languages. The tests check every file against English (keys, named arguments, plural forms).

## 0.2.0-alpha.15

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.14

### Minor Changes

- An action on a whole collection has its button: `CollectionAction` in the `actions` of a list page runs `POST /api/v1/<plural>/actions/<verb>`, shows a refusal as a toast, and loads the list again after a success. A list page's `actions` may now be a function of the page controls (`reload`, `setSelected`), as `detail` and `dialogs` are; a node keeps working as before.

## 0.2.0-alpha.13

### Minor Changes

- Own records (hub ADR 0034): `OwnerScopeFilter` and `useOwnerScope` (the _Mine_ and _All_ choice of a list, kept in the address) and `OwnerSelect` (the department select of a form), with English and Czech texts.
- Files while a record is created (hub decision FA4): `FilesToAdd` and `useFilesAtCreation` let a create form choose files that are sent once the record is saved, one after the other; a refused file leaves the record in place and a notice names the files to add again from its page.

## 0.2.0-alpha.12

### Minor Changes

- Every `ListPage` has _Export to Excel_: an `.xlsx` file with every row of the list as it is filtered, searched and sorted, and the columns shown. Dates, numbers and yes/no are typed cells. The file is made in the browser from the list's own `load`, so it holds only what the person may read. A list of more than 10,000 rows (`exportLimit`) asks before it exports the first ones; a long export shows its progress and can be cancelled; `exportable: false` takes the button away.

  **For the screens of an application** (the button is there without any change): use `...pageParameters(query, 25)` for `limit` and `cursor` in `load`, so an export reads 200 rows a call and knows how many there are; give a column drawn as a badge or a linked record a `value`, otherwise the file has its raw property (an id). Newly generated screens use `pageParameters` already.

  **For a design system of your own:** `DataGrid` has the optional `onVisibleColumnsChange`; without it an export holds every column.

- An export to Excel writes the names of linked records instead of their ids.

  - `@eolent/shell`: `useListPage` and `ListPage` take `exportNames`, by column: how the names behind a column of ids are read (`NamesReader` of `@eolent/shell/data`, with `takesIds` and `byIds`). Names are read 50 in a call where the records' list takes `filter[id]`, which lists generated by the same release of the backends do. Where it does not, at most 200 names are read one by one. A name that was not read leaves the id in the file, and the message at the end says how many.
  - `@eolent/web`: a generated list gives `exportNames` for its references, with one new file for each record referred to (`ticket-names.ts`). A screen made earlier keeps working and exports the ids; to give it names, add that file and the option as a newly generated screen has them.
  - The fonts of the file name their family (sans serif), for a viewer that does not have Calibri.

- `RecordFiles`: the files of a record as a related part of a `RecordSection`. It lists them with size, date and who added them, downloads one (the bytes come through the client's `download` because a link cannot carry the token), sends several one after the other with progress and _Cancel_, names a refused file and why, and removes one after a question. The chooser and _Remove_ show only when the page passes `upload` and `remove`. The save-the-file helper of the Excel export is now shared (`saveFile`).

### Patch Changes

- The writer of Excel files that the export of a list will use (`src/xlsx.ts`, not exported yet): one sheet with a bold, frozen and filtered header, and typed cells (text, number, yes or no, date, moment). No dependency: the platform's `CompressionStream` compresses. A text is always text, so a value that looks like a formula never runs.

## 0.2.0-alpha.11

### Minor Changes

- `Shell` takes `versionCheck` (`{ current, url?, intervalSeconds?, reload? }`): when the deployed build id in `version.json` differs from the running one, or a lazy file of the build fails to load, a dismissible notice with Reload tells the person that a new version is available. It never reloads by itself, and the browser asks first when a form holds unsaved input. The texts are `shell.version.*` (English and Czech); `useNewVersion` is exported.

## 0.2.0-alpha.10

### Minor Changes

- One web build works against single-tenant and multi-tenant deployments (hub ADR 0017). `Access` has `tenancy` (`single` or `multi`, read from `GET /api/v1/me/access`; a missing or unknown value is `multi`, so older backends behave as before) and `isSingleTenant`, and a route, menu item, create entry or search can say `multiTenantOnly: true`: a `single` deployment never shows it. The host screens (tenants, host jobs, host settings, host webhooks) are marked, and the shell shows no tenant name in a single-tenant deployment.
- `useGridQuery` takes `searchable: true` for a list whose operation takes a search `q`: the search is kept in the address beside the sort and the filters (`?q=...`, typing replaces the history entry), `search` and `onSearchChange` feed the search box, `apiQuery` goes into the `query` option of the call, and `key`, `filtered` and `clear` cover it. The users and tenants lists use it instead of their own `useSearchState({ q })`; their addresses are unchanged.
- A refusal of a page action can show as an error toast instead of in the page (list page plan L1b). `Toast` of `@eolent/ui` takes `tone="error"` (a contract change: the README, the contract tests and the plain proof kit have it). In `@eolent/shell`, `useToast().problem(refusal)` shows the problem's title, detail and trace id with a copy button; it stays until closed, has `role="alert"`, and outlasts every older success or info toast; only when three refusals are open does the oldest refusal make room (the newest toast is always shown). `notify` takes `success` or `info`, as before (the type is now named `NoticeTone`). `useChange().run(call, { failure: "toast" })` sends a refusal there, keeping a `412` and field errors in `problem`. `ProblemAlert` and the toast show the generic title for a title that is its own key (`<code>.Title`), which a backend sends when it has no message for the code.
- `ListPage` and `useListPage` (list page plan L1c): a list page in one fixed layout (title and page actions, search box, toolbar filters and _Clear filters_, the list's problem, the grid, _Load more_, the open record), with the sort, the filters, the search and the open record in the address. New shell texts `shell.list.search` and `shell.list.more` (English and Czech). The audit log is the first screen built on it; its own grid and load-more texts are gone, the shell's are used.
- The users and roles screens are `ListPage`s (list page plan L1d). `ListPage` gains `dialogs` (a create form, always mounted), `gridLabels` (a screen's own wording of a grid label, such as "Any state") and `ListPageControls` (`reload`, `setSelected`), which `detail` and `dialogs` receive to change the list after an action. The search box of every `ListPage` is now a plain text box (`type="text"`, as the screens had it), so its role is `textbox`, no longer `searchbox`: a test or a selector that finds it by role looks for `textbox`. (`ListPage` is new in this release, so no released screen had the other role.) The identity screens look the same; their own grid and clear-filters texts are gone, the shell's read the same.
- `useListPage` also returns `items`, the rows loaded so far, for what a screen derives from them (the sample's gadgets read the names of their parents). The sample's gadgets list is a `ListPage` (list page plan L1d).
- The list screens that `entity add --ui` writes are `ListPage`s (list page plan L1e): `useListPage` with the declared sort and filters, the columns, the create button in the empty state, the open record and the create dialog, instead of their own composition. A screen written before keeps its code until it is moved (the `update-screens` skill). `ListPage` takes `empty.action`, a create button shown beside the "nothing yet" text only.
- The read side of a record (L2a of the record page plan). `FieldSpec` of `@eolent/shell/forms` is now a type that also describes how a record's field is read: `readOnly`, `formOnly`, `secret` with `setField`, `display` (`text`, `date`, `datetime`, `number`, `money`, `boolean`, `badge`, `code`, `link`, `record`), `tones`, and for `money` its `currencyField` or `currency` and for `record` its `recordBase` (a `money` field without its currency or a `record` field without its page no longer compiles). `RecordFields` shows a record with that description: a `DetailList` in the columns of the two-column form, values formatted in the user's culture, an empty value as a dash read as "Not set", a secret only as set or not set. `Fields` shows a `readOnly` field as text and makes a `secret` a password box, and validation skips a `readOnly` field. New `useDateTime` in `@eolent/shell`: date and time in the browser's time zone. New English and Czech texts `shell.record.*`. `Detail` of `@eolent/ui` takes `wide` to take the whole row of its `DetailList`, and the label of `FormField` has the id `${htmlFor}-label`; an implementation of the contract adds both.
- `RecordSection` in `@eolent/shell` (L2b of the record page plan): the open record of a list page in one fixed layout. The record's name with its state as a badge; its own actions, _Edit_, the destructive action and _Close_ in that order; the fields as a read view that _Edit_ turns into a form in place (only the changed fields sent, one save at a time, field errors at their fields, a move away with unsaved changes asks first); the related parts under the fields, each with its own permission. On a `412` the form keeps what was typed until the person agrees to load the current version. A record in a moving state is read again on a timer, paused while editing, and a change it sees calls `onChanged`, so the list and the record never disagree. `RecordValue` of `@eolent/shell/forms` shows one formatted value. The webhook subscriptions detail is the first screen built with it: it opens as a read view, and the subscription is changed with _Edit_.
- The details of a user and a role are `RecordSection`s (record page plan, L2d): they open as a read view with _Edit_ in place, _Disable user_, _Enable user_ and _Delete role_ are in the header and report in a toast, and the roles of a user and the permissions of a role are related parts instead of tabs. In `@eolent/shell`, `RelatedPart.render` gets a second argument, `changed`, for a part that changes the record itself; `RecordUpdate.shown` leaves out _Edit_ for a record that cannot be edited; and while the form is open the related parts are not rendered and the actions are disabled, so a read they cause cannot replace what was typed.
- The open audit entry is a `RecordSection` (record page plan, L2d): the outcome beside the title, the ids with a copy button, the record's type and id as two fields, and the change set as a related part. The text `audit.close` is gone (the button is the shell's). In `@eolent/shell`, `fields` of `RecordSection` may be a function of the loaded record, for a record that decides which fields it has or how one is shown.
- `FieldSpec` takes a `picker`: a function that draws the `EntityPicker` of a reference to another record in a form, in place of an input, so one field description serves both views of a record with references (record page plan, L2d). `PickerField` is what it is given. The form of a `RecordSection` no longer repeats a `readOnly` state field: the badge in the header shows it.
- The detail that `eolent-web screens` writes is a `RecordSection` (record page plan, L2e): the record as text, _Edit_ in place, _Remove_ in the header, the sections of the children as related parts. It replaces the form that was always open and, for an entity without an update, the disabled form. References are `picker` fields, so one field description serves every form and the read view. Screens written earlier are not changed. The section of children that are only read no longer imports what it does not use, which failed the type check.

  In `@eolent/shell`, the `title` of a `RelatedPart` is optional (leave it out when the content is a section of its own), and `labelField` works for a `text` field: the name of a referred record that has no page.

### Patch Changes

- The tenant detail is a `RecordSection` (record page plan, L2d): it opens as a read view with the state beside the name, _Suspend tenant_ (asks first) or _Reactivate tenant_ in the header with a toast, _Edit_ for the slug and the name in place, and _Invite administrator_ as a related part instead of the three tabs. The tenant id keeps its copy button and the reason it matters: in `@eolent/shell`, the read view now shows a `readOnly` field's `help` under its value. While the form is open, a `readOnly` field is shown as the read view shows it (a date in the user's culture), no longer as the raw value; `Fields` takes the loaded `record` for that.
- The open job is a `RecordSection` (record page plan, L2d), for the tenant's and the host's jobs: _Paused_ beside the name, _Run now_, _Pause_ and _Resume_ in the header, the runs as a related part. A refused action is an error toast, and what pausing and resuming do is said in their toasts instead of beside the buttons; the texts `jobs.close` and `jobs.action.*.help` are gone. In `@eolent/shell`, each action of a `RecordSection` has an idempotency key of its own, kept for a retry after a failure and renewed after a success: before, a second press after a success sent the key of the first, so the backend answered with the first result and did nothing.

## 0.2.0-alpha.9

### Patch Changes

- The menu marks the most specific entry as current: an entry for `/approvals` is no longer highlighted on `/approvals/delegations` when another entry matches that path better (the longest matching entry address wins). A nested route with no entry of its own still keeps its parent entry current.

## 0.2.0-alpha.8

### Minor Changes

- `declaredColumns` and `useGridLabels` for a grid whose list is read from the application's generated client, and the `shell.grid.*` texts (English and Czech).

## 0.2.0-alpha.7

### Minor Changes

- `RecordLink` without `onSelect` links to a record of another page (used by the screens of entity definition version 2 that `@eolent/web` writes).

## 0.2.0-alpha.6

### Minor Changes

- The client types its `sort` option from the new generated `SortableProperties` (`x-eolent-sortable`, also `ErpSortableProperties`); `@eolent/shell` has `useGridQuery`, which keeps the sort and the column filters of a `DataGrid` in the address and gives them in the forms of the grid and of the API.
- The shell draws only with the parts of the `@eolent/ui` contract (DS1c-2 of `docs/plans/design-system-seam.md`): the header, the menu, the main area, the person's menu, the "Go to" palette, the pickers' lists, the toasts, the form footer and the alerts of a problem, so an application that swaps `@eolent/ui` for its own implementation gets an on-brand shell. Nothing looks different with the default kit. `RecordLink` takes `variant` and `size` (it is the contract's `Link`), so a screen can make the name in a row look like a ghost button without a class; `className` still works for an application's own code. A class attribute or a styling import in `packages/shell/src` now fails the lint.
- **Breaking: an application must list `@eolent/ui` in its own dependencies.** `@eolent/ui` is now a peer dependency of the screen packages (`>=0.2.0-alpha.0 <0.3.0`, one Eolent minor) instead of a dependency, so an application swaps in its own implementation of the `@eolent/ui` contract with the package alias alone, without an `overrides` block, and gets one copy of the kit. An application that installs `@eolent/shell` must have `@eolent/ui` in its own dependencies (the web template and the samples already do). A company's implementation is versioned inside the Eolent minor it implements (`docs/design-system.md`).

### Patch Changes

- Two `useSearchState` hooks on one page (a search box and the filters of a `DataGrid`) no longer undo each other when both change in one event: the second change starts from what the first left in the address, so "Clear filters" clears the search and the column filters together.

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

- Released in lockstep with `Eolent.*` 0.2.0-alpha.1 (no change in this package). `@eolent/parties` and `@eolent/invoicing` are no longer published from this repository: their 0.2.0-alpha.1 comes from `eolent-parties-react` and `eolent-invoicing-react` (hub ADR 0013).

## 0.1.0-alpha.2

### Patch Changes

- Released in lockstep with `Eolent.*` 0.1.0-alpha.2 (no change in this package).

## 0.1.0-alpha.1

### Minor Changes

- 7c115ed: Client-side validation of forms. `FieldSpec` gains `maxLength` and `format: "guid"`; `validateValues(specs, values, t)` returns the message of the first broken rule of each field (required, longest text in UTF-16 code units like the backend, whole number, number, e-mail address, identifier; an empty optional field is fine, a checkbox has no rule, a select and the date fields only "required") and `useValidation(specs)` keeps the messages of a form: `check(values, only?)` on submit (`only` limits it to the fields a patch sends) (false while a rule is broken, so nothing is sent), `edit(name, values)` while typing in a marked field, `clear()`. Pass `errors` to `Fields`: the first refused field takes the focus, as for a refusal by the backend, which still wins. New texts `shell.validation.*`, and `shellMessagesCs` carries the Czech texts of the session, the person's menu and the validation (an application adds it to the fallback of its translator for `cs`).
- 2426fdd: A company or a person is chosen with one combobox. The pickers (`EntityPicker`, `CompanyPicker`, `PersonPicker`) were a search box above a select of the first matches; they are now one box that shows the chosen name, searches the backend while the user types, and lists the matches to choose from with the mouse or the arrow keys, Enter and Escape (Enter does not submit the form; what was typed and not chosen is dropped when the box loses focus). The props and the backend calls are the same.
- 06521bf: Deactivating a company, person, seller, relationship name or catalog item, and removing a company address or a price, now ask first (ADR-0010-R2). `useAsk()` in the shell opens the question and runs the action only when it is confirmed; the texts are passed in by the caller.
- 8a55700: A "+ Create" button in the header: modules register `create` entries (`CreateDefinition`, `registry.creates(access)`), a choice goes to the list page with `?new=1`, and the page opens its create dialog (`useCreateRequest`). Company, person, invoice and product are offered.
- cc2e6cd: A searchable entity picker (`EntityPicker`, `useNamesById`) replaces the 200-item lookups: the memberships filters and form find companies and people by typing, and the list names its rows by reading each record, however many exist.
- cd52f32: The filters of a list are in the address. `useSearchState(defaults)` keeps the filters of a list page in the query string (`/invoices?status=draft&from=2026-01-01`): a filtered list can be linked, reloaded and left with Back, typing replaces the history entry, a filter at its default value is left out, and a record that opens keeps the filters. `Shell` takes an optional `search` and its `onNavigate` gets `{ replace }`; a host that gives neither keeps the filters as plain state. The companies, people, memberships and invoices lists use it and have a "Clear filters" button.
- 4053db5: The buttons of a form in a dialog stay at the bottom of the dialog (`FormActions`) while a long form scrolls above them, so Create and Save are never below the fold. Used by the create and edit dialogs of companies, people, memberships, relationship names, sellers, invoices, master data and the line editor.
- 69b49f5: Forms show a refusal where the user is looking: `Fields` focuses the first field the backend refused (scrolling it into view in a long dialog) and marks required fields with an asterisk (`FormField` gets a `required` prop); `ProblemAlert` scrolls into view when it appears and has a "Copy reference" button for the trace id (`shell.error.copy`, `shell.error.copied`).
- ff743e0: `Fields` has two more field types, `checkbox` (the value is the text `"true"` or `"false"`) and `datetime` (a `datetime-local` input). The helpers that turn typed text into JSON values are exported from `@eolent/shell/forms`: `numberOrNull`, `integerOrNull` (moved from `@eolent/invoicing`, which now imports them) and the new `booleanOrNull`. Generated screens (`eolent entity add --ui`) use them.
- 124817d: A keyboard way around the application: "Go to" (Ctrl or Cmd + K, or the button in the header) opens a dialog with a search box and the pages the caller may open, with the section of each. Typing narrows the list (letters without accents match), the arrow keys move, Enter goes, Escape closes. The list is the menu, so it follows the caller's access and the registered modules. New texts `shell.palette.*`, English in the shell's messages.
- 2ca183e: New package: the Invoicing master-data screens (sellers with bank accounts and number series, tax rates, units, products, customer groups, price lists with prices, the invoicing settings of a customer) as a frontend module for the shell, with English and Czech texts. `@eolent/shell/forms` gets the form fields, the create and patch bodies of a form and the stale-record notice that the screens of both modules share.
- 9ad8a1f: Countries, currencies and languages are chosen from a list. `FieldSpec.suggestions` shows a list that narrows while typing (a browser `datalist`) and `useIsoSuggestions()` gives the ISO 3166 countries, ISO 4217 currencies and ISO 639-1 languages named in the language of the user. The fields stay free text, so a value outside the list is still sent and the backend judges it. Used for the country and language of a company, address and person, the currency and print language of an invoice, the currencies of a seller and of a price list.
- 21918d2: Lists say what to do and read better. `EmptyState` (ui) shows a sentence and the create button of the list when it has no records yet (companies, people, invoices, master data); with filters set the list says "Nothing to show" instead. `useDate` (shell) writes calendar dates for the reader's culture; the invoice list and the read-only invoice use it. The invoice list has visible labels on its date filters, a Due date column, a Seller column when the tenant has more than one seller, and a muted draft number; the read-only invoice leaves out an empty language and note.
- 10a69a1: The menu has sections. A menu entry may name a `group` (`sales`, `directory`, `catalog`, `settings`; any lowercase id): the shell lists the entries without a group first, then each group under its heading (`shell.group.<id>`, English in the shell's messages) in the order of its first entry. Parties and Invoicing put their entries in Sales (Invoices), Directory (Companies, People, Memberships), Catalogue (Products, Price lists, Customer groups, Units, Tax rates) and Settings (Sellers, Customer settings, Relationship names), with the daily work first.
- 29c4ca5: Numbers are typed more comfortably. `FieldSpec` gets `type: "decimal"` and `"integer"` (a numeric keyboard on a phone, right-aligned digits; the text is still sent for the backend to judge), used for quantity, unit price, VAT rate percent, conversion rate and payment terms. A line form with no product in the catalogue says where products are made and that a line can be typed without one.
- 9628e35: An open record is in the address. Route paths may have parameters (`/invoices/:id`; `matchRoute` returns the route and the decoded values, `RouteMatch`), the shell gives a page its parameters (`useRouteParams`), and `useSelectedRecord` / `RecordLink` keep the record of a list page in the URL. The companies and invoices pages are also served at `/companies/:id` and `/invoices/:id`: the row is a real link, and a record can be linked, reloaded, opened in a new tab and left with Back. The menu entry of a list stays current while one of its records is open, and the document title follows it.
- f00a1b7: The "Go to" palette finds records: a module registers searches (`ModuleRegistration.search`, `SearchDefinition` with a `useSearch` hook; `registry.searches(access)`), and the palette runs them after two characters, with a short delay, and lists the results after the pages. Companies, people and invoices (by document number) are searched.
- b306869: For the screens of the business modules: `@eolent/ui` gets `Textarea`, `Select`, `FormField`, `Tabs`, `Dialog` (the native element) and `LoadMore`; `@eolent/shell/data` gets `useResource`, `useList` (keyset paging), `useChange` (pending state, idempotency key, field errors, 412), `fieldErrors` and `createMessageCatalog` (module messages with their own prefix).
- 6a7e35a: A session that was lost without a sign-out can be told apart. `createClient` takes `onUnauthorized({ sentToken })`, called when the backend answers `401` (an error in the callback does not change the error that is thrown). `AuthSession` gains the optional `hasEnded()` (true from the moment a signed-in user is gone because the token expired, the renewal failed or the backend refused the token, until the next sign-in; a sign-out by the person does not set it) and `invalidate()` (drops the stored user at once). The OIDC session implements both. `shellMessages` has the texts `shell.session.ended.title`, `shell.session.ended.detail` and `shell.session.signIn` for the page that says "Your session has ended".
- 40953cf: The shell sets the document title (`Page · Product`) from the menu entry of the current route, has a skip-to-content link (`shell.skipToContent`) and an `actions` prop for the application's own header controls such as language and theme. The signed-in name is cut with an ellipsis instead of pushing the header wide.
- 8eea117: The shell fits a narrow screen: below the `md` breakpoint the menu is a drawer that a header button opens (`shell.menu.toggle`, `aria-expanded`), closed by a choice, Escape or a click outside; the header and page padding shrink, the signed-in name is hidden, and wide tables scroll inside the page instead of widening it. The document title is restored when the shell unmounts.
- c5db28e: First version of the admin shell: `Shell` (header with the user, menu built from the module registry for what the caller may see, the page of the current path with an access check, not-found, no-access and loading states), `ErrorBoundary` and `ProblemAlert` (problem details with the trace id), and the translator for ICU messages (`createTranslator`, `loadTranslator`, `I18nProvider`, `useT`) over intl-messageformat.
- 91297ed: What the user did is confirmed. The shell has toasts (`ToastProvider`, `useToast().notify`): a short message in a polite live region at the bottom of the window, closed after five seconds or with its button, at most three at a time; outside a shell they do nothing. `useChange().run` shows "Saved" after a change and "Created" after a create by itself, takes `success` for its own text or `null` for none, and a failure shows none (the page shows the problem). Confirming an invoice and deleting a draft say so ("Invoice confirmed", "Draft deleted"); asking for a print link says nothing.
- 530b642: Long forms use two columns. `Fields` takes `columns={2}` (two columns from the small breakpoint up; a textarea or a field marked `wide` takes the whole row); the detail forms of a company, person, seller and invoice, and the customer settings, use it, dialogs stay one column. The sentence of an action row (Deactivate, Erase) now describes its buttons for assistive technology.
- 68b3800: Removing an invoice line is quiet (a ghost button) and the toast offers Undo for ten seconds, which adds the line again; toasts can carry an action (`notify(message, tone, { label, run })`, `ChangeOptions.undo`).
- e41016d: Leave a form without losing it by accident, and a proper heading structure. `useUnsavedChanges(dirty)` tells the shell that a form holds input that is not saved: a move from the menu, the "Go to" palette or a record link asks "Leave without saving?", and closing the tab shows the browser's question. The edit forms of a company, person, seller and invoice header use it. `CardTitle` takes `as="h1" | "h2"`: the main card of every page is the page's `h1`, a record that opens under it an `h2`. The "Go to" button shows ⌘ K on Apple devices.
- ecf8f78: The header has a person's menu and shows the tenant. `GET /api/v1/me/access` may carry the tenant's display name (`tenantName`, optional in the specification): `parseAccessResponse` reads it (anything but a non-empty string is taken as no name, so a cosmetic field never stops the application) and `Access.tenantName` has it. `Shell` shows the name beside the title, and the user, the application's own controls (`actions`: language, theme) and Sign out are in a menu behind an avatar button named "Account menu: <name>" (a disclosure panel: Escape closes it and returns the focus to the button, so does a click outside). With nobody signed in the controls stay in the header as before. New texts `shell.user.menu` and `shell.user.tenant`. **Tests and applications that clicked "Sign out" or the language and theme buttons in the header open the menu first.**

### Patch Changes

- Updated dependencies [e9ac85a]
- Updated dependencies [308ecf3]
- Updated dependencies [0b2eb74]
- Updated dependencies [3808e18]
- Updated dependencies [268d018]
- Updated dependencies [8fe4adc]
- Updated dependencies [722553c]
- Updated dependencies [dda45f8]
- Updated dependencies [1f5880f]
- Updated dependencies [8a55700]
- Updated dependencies [d9bbe03]
- Updated dependencies [69b49f5]
- Updated dependencies [64bd24d]
- Updated dependencies [0f58ce4]
- Updated dependencies [198b5c2]
- Updated dependencies [b34976b]
- Updated dependencies [21918d2]
- Updated dependencies [10a69a1]
- Updated dependencies [9628e35]
- Updated dependencies [f00a1b7]
- Updated dependencies [b306869]
- Updated dependencies [6a7e35a]
- Updated dependencies [b55e159]
- Updated dependencies [e41016d]
- Updated dependencies [ecf8f78]
  - @eolent/api-client@0.1.0-alpha.1
  - @eolent/ui@0.1.0-alpha.1
  - @eolent/core@0.1.0-alpha.1
