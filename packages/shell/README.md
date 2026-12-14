# @eolent/shell

The admin shell: layout, the menu from the module registry, the route outlet with its access check, the error boundary with the problem-details display, and the ICU message translator.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/shell
```

```ts
import { Shell } from "@eolent/shell";
```

## Using it

`Shell` is router-agnostic: the application owns the router and gives `path` and `onNavigate`. Pages read their route with `useRouteParams()`, keep the open record in the address with `useSelectedRecord(base)` and their filters with `useSearchState(defaults)`. Texts are keys passed through `useT()` (ICU MessageFormat behind `Translator`; the kit has no display text of its own). `@eolent/shell/data` has the loading and changing hooks the generated screens use (`useResource`, `useList`, `useChange` with `If-Match` and `Idempotency-Key` built in) and `@eolent/shell/forms` the form pieces (`Fields`, `useValidation`, `StaleNotice`). `useAsk()` asks before a removal: `ask({ title, detail, confirmLabel, cancelLabel, destructive: true }, action)` and the returned node is the dialog.

```tsx
import { useAsk, useT } from "@eolent/shell";
```

## API

### `@eolent/shell`

- `I18nProvider` (function): Provides the translator. Without it the shell's own English texts are used, and every other key shows as itself.
- `useCulture` (function): The culture of the nearest translator.
- `useDate` (function): A date written for the reader's culture (`2026-11-25` as `Nov 25, 2026` or `25. 11. 2026`). The backend's dates are calendar dates without a zone, so the formatting is done in UTC to keep the day; a value that is not a date is returned as it is.
- `useT` (function): The `t` function of the nearest translator.
- `useAsk` (function): A question before an action that deletes, removes or deactivates a record (ADR-0010-R2). `ask(question, action)` opens the dialog and runs `action` only when the user confirms; the returned node is the dialog and goes anywhere in the page's markup.
- `Question` (interface): What a confirmation says: the texts are passed in already localized, the kit has no strings of its own.
- `ErrorBoundary` (class): Catches errors thrown while rendering below it. An `ApiError` shows as problem details; anything else as a plain failure. "Try again" renders the children again.
- `ProblemAlert` (function): Shows what the backend said went wrong: its title and detail, and the trace id to quote to support. The code is for branching, never for display. A problem the client made up (`Eolent.Unexpected`) and a title that is its own key (`<code>.Title`, a backend without the message) show the shell's generic title.
- `RecordLink` (function): A link to a record: a plain click calls `onSelect` (which opens the record, see `useSelectedRecord`), anything else (open in a new tab, copy the address) is an ordinary link to the record's address. Without `onSelect` it links to a record of another page (the ticket a comment belongs to): a plain click moves there through the shell, without this page's query string. It is the contract's `Link` of `@eolent/ui`: `variant` and `size` make it look like a `Button` of them (the name in a list row: `variant="ghost" size="sm"`); `className` stays for an application's own code.
- `RouteProvider` (function): Gives the pages the path, the parameters of their route and `navigate`. The shell renders it around the page; a test of a page may render it too.
- `recordPath` (function): The address of a record of a list page: `/invoices` and `42` give `/invoices/42` (the id is escaped).
- `useCreateRequest` (function): Opens a create dialog when the page was reached through "+ Create" (`?new=1` in the address): `onRequest` runs once, and the mark is taken out of the address (the history entry is replaced), so a reload or Back does not open it again. Outside a shell nothing asks.
- `useRouteParams` (function): The values of the parameters of the current route (`{ id }` for `/invoices/:id`); empty outside a shell.
- `useSearchState` (function): The filters of a list page, kept in the query string of the address so that a filtered list can be linked, reloaded and left with Back, and the page's other state is not touched. `defaults` names the filters and their values when nothing is chosen (a filter at its default value is left out of the address). The result is the current values and `update`, which changes some of them in one move (typing replaces the history entry, so Back leaves the page, not every letter). When the host does not give the shell the query string, as in the test of a page, the filters are plain state.
- `useGridQuery` (function): The sort and the column filters of a `DataGrid`, kept in the address (`?sort=-createdAt,name&filter[status]=active`, the filter names as the API writes them), so that a sorted and filtered list can be linked and reloaded. It takes the properties the list declares (`SortableProperties[path]` and `FilterableProperties[path]` of `@eolent/api-client`, as the type arguments, so an undeclared property is a compile error) an optional `defaultSort` and `searchable` (the operation takes a search `q`), and returns `sort`, `filters`, `onSortChange` and `onFiltersChange` for the grid, `search` and `onSearchChange` for the search box (kept in the address as `?q=`, replacing the history entry as the filters do), `apiSort`, `apiFilter` and `apiQuery` (`{ q }` trimmed, or nothing) for the `sort`, `filter` and `query` options of a call, a `key` for the `deps` of `useList` (a new sort, filter or search starts again from the first page), `filtered` (a filter set or a search typed) and `clear` (both, and the default sort). A name in the address that the list does not declare is ignored.
- `declaredColumns` (function): The columns of a `DataGrid` cut to what the list declares (`{ sortable, filterable }`): a column sorts when its `id` is sortable and keeps its filter only when it is filterable. For a screen that reads the declarations from the generated client.
- `useGridLabels` (function): The labels of a `DataGrid` from the shell's `shell.grid.*` texts (English and Czech).
- `GridQuery` (interface): What `useGridQuery` returns.
- `GridQueryOptions` (interface): What a list declares for `useGridQuery`: `sortable`, `filterable` and the optional `defaultSort` and `searchable`.
- `ListPage` (function): A list page in one fixed layout, the way a list screen is built: the title (the page's `h1`) with the page's `actions` beside it, an optional `description`, a toolbar with the search box (when `searchable`, searching as the user types after a short pause), the screen's own `toolbar` filters and _Clear filters_ while a filter or a search is set (it also drops a search typed but not yet sent), the problem of the list with _Try again_, the `DataGrid` with its column control and column filters, _Load more_, and the open record (`detail(id, close, controls)`) under it. The sort, the filters, the search and the open record (`<base>/<id>`) are in the address. Takes the `ListPageOptions`; draws only with the parts of the `@eolent/ui` contract. A page action reports through a toast (`useChange().run(call, { failure: "toast" })`), never inside the page.
- `useListPage` (function): The same as `ListPage`, for a screen that wires actions to the list: returns `element` (the page), `items` (the rows loaded so far), `reload`, `selected`, `setSelected` and `grid` (the `useGridQuery` result).
- `ListPageOptions` (interface): What a screen gives a list page: `title`, `description`, `sortable`, `filterable`, `defaultSort`, `searchable`, `load(query, signal)` (calls the client with the query's `sort`, `filter`, `q` and `cursor`, returns a page of items), `deps` (what else a reload depends on, such as the client; the same length on every render), `columns` (or a function of `open(id)`, for a `RecordLink`'s `onSelect`; keep its identity stable), `getRowId`, `base` (the list's address), `empty` (`none`, `noMatch` (default the shell's) and `action`, a create button shown beside `none` only), `searchLabel`, `gridLabels` (the screen's own wording of grid labels), `actions`, `toolbar`, `detail(id, close, controls)` and `dialogs(controls)` (a create form, always mounted).
- `ListPageControls` (interface): What `detail` and `dialogs` of a list page get: `reload` (load the list again) and `setSelected` (open or close a record), to change the list after an action.
- `ListPageState` (interface): What `useListPage` returns: `element`, `items`, `reload`, `selected`, `setSelected`, `grid`.
- `ListQuery` (interface): What `load` of a list page is given: `sort`, `filter` (as the API names them), `q` (trimmed, absent when empty) and `cursor` (absent for the first page).
- `GridFilterKey` (type): A filterable property, or one of its range bounds (`occurredAt[gte]`, `occurredAt[lte]`).
- `useSelectedRecord` (function): The record a list page has open, kept in the address so that it can be linked, reloaded and left with Back. Inside a shell the selection is the `id` parameter of the route (`/invoices/:id`), and choosing a record, or closing it (`undefined`), navigates to `base/<id>` or `base`. Outside a shell, as in the test of a page, it is plain state of the page.
- `NavigateOptions` (interface): How a move is made: `replace` changes the current entry of the history (filters being typed) instead of adding one.
- `useIsoSuggestions` (function): The countries, currencies and languages as suggestions in the language of the user: the code is what is stored, the name what is read. The fields stay free text, so a code that is not in the list is still sent and judged by the backend.
- `Suggestion` (interface): One suggestion of a field: what is stored (`value`) and what the user reads (`label`).
- `Shell` (function): The admin shell: a header with the user, a menu built from the registry for what the caller may see, and the page of the current path with an access check and an error boundary.
- `useUnsavedChanges` (function): Tells the shell and the browser that a form holds input that is not saved: while `dirty` is true, a move to another page in the shell asks "Leave without saving?" first, and closing or reloading the tab shows the browser's own question. Pass whether the form differs from the loaded record (not whether the user typed), so a saved form, or one put back as it was, does not ask. Going back with the browser's Back button cannot be held, which is why the question is for the menu, the palette and the links of the shell only.
- `ToastProvider` (function): The messages that confirm what the user just did ("Saved"): a live region (`aria-live`, with no `status` role, which a spinner already has) at the bottom of the window, so assistive technology announces them, with at most three at a time.
- `toastActionDuration` (value): How long a message with an action ("Undo") stays: reading it and deciding takes longer than reading a confirmation.
- `toastDuration` (value): How long a message stays, in milliseconds.
- `useToast` (function): The toasts of the shell: `notify("Saved")`. Outside a shell it does nothing.
- `ToastAction` (interface): A button in a toast that takes back what the message confirms ("Undo"): it runs once and closes the toast.
- `ToastTone` (type): `"success" | "info" | "error"`: how a toast looks.
- `NoticeTone` (type): `"success" | "info"`: the tones `notify` takes; an error goes through `problem`, so it is announced and kept like every refusal.
- `Toasts` (interface): What `useToast` returns: `notify(message, tone?, action?)`, and `problem(refusal)`, which shows a refusal as `ProblemAlert` does (title, detail, trace id with a copy button), stays until it is closed, is announced at once (`role="alert"`) and outlasts every older success or info toast (of at most three, the oldest success or info toast goes first; when only refusals are left, the oldest refusal goes, so a burst of failures cannot fill the window; the newest toast is always shown, so a confirmation or an Undo is never lost).
- `ShellProps` (interface): The props of `Shell`: `registry`, `access`, `path`, `search?`, `onNavigate`, `user?`, `onSignOut?`, `actions?` and `title`.
- `ResourcesFormatError` (class): Thrown by `parseResources` when the localization body does not have the documented shape.
- `createTranslator` (function): Creates a translator. A message that is not valid ICU is shown as written rather than breaking the page.
- `loadTranslator` (function): Loads the messages of a culture with a function that gets the operation's JSON body (the API client's `get`, a test double).
- `parseResources` (function): Reads the localization operation's body, or throws `ResourcesFormatError`.
- `shellMessages` (value): The shell's own English texts, used for a key the loaded messages lack. They use the frontend's `shell.` prefix; a backend can override any of them by shipping the same key.
- `shellMessagesCs` (value): The Czech texts of the shell that the kit itself carries: the session, the person's menu and the validation messages. The rest of the Czech shell texts come from the application or the backend's localization resources; an application adds these to the fallback of its translator for the culture `cs` (`{ ...shellMessages, ...shellMessagesCs, ...modules }`). Every key is a key of `shellMessages`.
- `LocalizationResources` (interface): The body of `GET /api/v1/localization/resources/{culture}` (spec/localization.md section 6).
- `MessageValues` (type): What a message can be given for its named arguments (`Hello, {name}`).
- `Translator` (interface): Turns a message key into text for one culture. The kit knows only this interface; ICU MessageFormat is behind it.
- `TranslatorOptions` (interface): The options of `createTranslator`: `culture`, `messages`, `fallback?`, `onMissing?` (called once per missing key) and `onInvalid?` (called once per key whose message is not valid ICU).

### `@eolent/shell/data`

- `problemOf` (function): A problem for a failure that is not an `ApiError` (a network error): shown as "something went wrong", with no internals.
- `fieldErrors` (function): The per-field messages of a validation problem: the pointer of each item (`/lastName` becomes `lastName`, `/addresses/0/city` stays a path) to its detail, or its code when it has none.
- `hasErrorCode` (function): Whether a problem has a violation with this code (for example `Parties.Person.NameExists`): for a form that asks the user for something only when the backend asked for it.
- `useResource` (function): Loads a resource when `deps` change and again on `reload()`. A change of `deps` (another record) starts again from loading, but it does so in an effect, so the render in which `deps` changed still returns the previous record: key the screen by the record's id (`key={id}`, as the generated detail does) and it never shows one record under another's key; `reload()` keeps the value on screen until the new one arrives, so a form that is open stays mounted and what was typed in it stays. A late answer of an old load is ignored.
- `useList` (function): A keyset-paged list: the first page loads when `deps` change (a new filter, a new search), `more()` appends the next one with the cursor the backend gave. A late answer for an old filter is ignored, and a failed page keeps what was loaded and shows the problem.
- `newIdempotencyKey` (function): A new idempotency key (spec/api-conventions.md section 7): a UUID, made once for an intended create and reused for every retry of it.
- `useChange` (function): A change (a create, a patch, an action) with the rules of the concurrency and idempotency conventions built in.
- `createMessageCatalog` (function): Creates a catalog of module messages.
- `useNamesById` (function): The names of records read by id, for the rows of a list that shows who or what they point at (a company, a person): one read per distinct id, kept across renders, so a list that grows by a page reads only the new ids. A record that cannot be read shows as its id. The `read` function gets the id and the signal and answers the name; it must be stable (made from a client): when it changes the kept names are dropped and read again.
- `Loaded` (type): What a load is in: loading, the value, or the problem.
- `Page` (interface): One page of a list as the API answers it (spec/api-conventions.md section 5).
- `ListState` (interface): The state of a keyset-paged list.
- `ChangeOptions` (interface): What a `run` may say about itself: `create`, `success`, `undo`, and `failure` (`inline`, the default, keeps a refusal in `problem`; `toast` shows it as an error toast, for a page action with no form of its own; a `412`, field errors, and any refusal when no `ToastProvider` is mounted stay in `problem`).
- `ChangeState` (interface): The state of a change in flight.
- `MessageCatalog` (interface): The messages of the modules, by culture: a module registers its catalog under its own prefix and the host builds the translator's fallback from them.

### `@eolent/shell/forms`

- `Fields` (function): The fields of a form, controlled by `values`; the error of a field is shown under it and marks it invalid.
- `FormActions` (function): The buttons at the foot of a form in a dialog. They stay at the bottom of the dialog while a long form scrolls above them, so Create is never below the fold (the sticky bar cancels the padding of the dialog to reach its edges).
- `validateValues` (function): What can be said about the values before anything is sent: a required field is empty, a text is longer than the backend takes (counted as the backend counts, in UTF-16 code units), a number is not a number, an e-mail address or an identifier has not the form. It returns the message of the first broken rule of each field that breaks one, keyed by the name of the field, in the language of `t`. The backend stays the authority (a rule it has and this does not is still shown from its answer); these rules only spare a round trip and say it earlier.
- `useValidation` (function): Client-side validation of a form (`validateValues`) with the state a form needs: `check(values, only?)` validates every field on submit (or just the named ones: the fields of a patch), shows the messages and says whether the form may be sent; `edit(name, values)` re-checks one field the person is typing in while it is marked, so its message goes away when it is right (and no new message appears under a field the person has not been refused for); `clear()` forgets the messages.
- `valuesOf` (function): The values of a form as the backend knows a resource: a missing or null property is an empty field.
- `createBody` (function): The body of a create: every field as trimmed text, an empty one as `null`. Text only: a number, a checkbox or a date-time field has to be converted before it is sent (`numberOrNull`, `integerOrNull`, `booleanOrNull`; the generated screens do it field by field in `modules/fields.ts`), or the API gets a string where it expects a number or a boolean. The generated type of a create body lists its properties as required (each may be null), and the backend's validators say which must have a value; the caller asserts the generated body type it sends.
- `patchBody` (function): The JSON Merge Patch of a change: only the fields that differ from the loaded resource, an emptied one as `null` (it clears the property). Values are text, like those of `createBody`: convert numbers and booleans before sending.
- `StaleNotice` (function): The notice of a change that was refused because the record changed meanwhile (`412`): what happened and a button that loads the current version. The texts are passed in already localized, because the module that shows it owns its messages; what the user typed stays in the form.
- `EntityPicker` (function): A picker of a record of which there can be any number (a company, a person), one combobox: the box shows the chosen record's name, typing in it asks the backend for the first matches (`search`), and the matches are a list to choose from with the mouse or the arrow keys, Enter and Escape. The chosen record stays under its name even when the search no longer finds it (`read` gets it by id). It replaces a select of "the first 200", which would hide the rest, and the two controls (a search box and a select) it used to be. The functions must be stable (made from a client); the texts come in already localized.
- `numberOrNull` (function): A number typed in a form as the JSON number the API wants; an empty field is null (the backend says whether it is required), text that is not a number stays text so that the backend refuses it with its own message.
- `integerOrNull` (function): A whole number typed in a form as the JSON number the API wants; text that is not a number stays text so that the backend refuses it with its own message.
- `booleanOrNull` (function): A checkbox value as the JSON boolean the API wants; an empty (untouched) field is null, and text that is neither `true` nor `false` stays text so that the backend refuses it, like the number helpers.
- `FieldSpec` (interface): One field of a form: its name is the property of the request body and the key of the message `parties.field.<name>` unless a label is given. The value of every field is text: a `checkbox` holds `"true"` or `"false"` (empty is unset: it shows as unchecked and `booleanOrNull` turns it into `null`, so a form for a create starts a checkbox at `"false"` when the API wants a boolean, as the generated screens do; a change sends only the fields the user touched), a `datetime` the value of a `datetime-local` input (`2026-11-26T10:30`).
- `Values` (type): The values of a form: field name to text (`Readonly<Record<string, string>>`).
- `PickerOption` (interface): What a picker shows of a record: its identifier and the name that names it.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
