# Plan: the Parties and Invoicing screens (plan item I3 and M1 screens)

Status: proposed 2026-11-25. David asked for the React side of the two modules after the backend merged (eolent-dotnet#37 to #44). This plan is reviewed and merged before any screen is written (working rule: plans are Markdown documents in a pull request).

## Goal

A user of the sample application can run the whole sales-invoicing flow in the browser: keep companies and people, set up a seller with series and bank accounts, tax rates, units, products and price lists, write a draft invoice, see the totals, confirm it and print it. Every screen follows the registry, access, shell and UI-kit rules of R3 to R5.

## What exists and what is missing

- Exists: `@eolent/api-client` (typed from `packages/api-client/openapi/v1.json`, which is the golden file of the `minimal` sample), `@eolent/core` (registry, access, tenant, auth), `@eolent/ui` (nine components), `@eolent/shell`, the sample app with one demo module (`apps/sample/src/modules.tsx`) and Playwright end-to-end tests against the backend sample.
- Missing in the backend repository: no sample host contains Parties and Invoicing, so there is no OpenAPI description of them to generate types from and nothing to run the screens against.
- Missing here: packages for the two modules, the UI components that forms and lists need, translations, and the end-to-end flow.

## Decisions

1. **One package per backend module**, as ADR 0004 says: `@eolent/parties` and `@eolent/invoicing`, versions in lockstep with the other packages. Each exports `partiesModule` / `invoicingModule` (the registry registration: routes, menu, permissions, features, same names as the backend `module.json`) and the page components, so an application can register the module or build its own pages from the pieces.
2. **Types come from one OpenAPI description of a host that has both modules, kept beside the existing one.** A new sample host `samples/erp` in eolent-dotnet (platform modules, Parties and Invoicing, PostgreSQL, test tokens like `minimal`) has its own golden `openapi.v1.json` and its own drift check. In this repository `packages/api-client/openapi/v1.json` **stays** a verbatim copy of the `minimal` golden file, so the existing equality check and the e2e job do not change. The erp description is added as `packages/api-client/openapi/erp.v1.json` with its own generated `src/generated/erp-schema.d.ts`, `pnpm api:refresh` and `pnpm api:check` learn the second file, and `createClient` becomes generic over the `paths` type (the default stays the minimal one), exported as `createErpClient`. AGENTS.md is updated in S1. The demo module of the sample app keeps using the minimal types and is untouched.
3. **No new runtime library without its ADR 0005 row first.** Forms use controlled React state and the validation items of problem details (`errors[].path`, `code`) mapped to fields; dialogs use the native `<dialog>`; selects use the native `<select>` until a design needs more. TanStack Table (MIT) is used for data grids: it is adopted in the hub's ADR 0005 (`docs/adr/0005-technology-choices-and-dependency-policy.md`, the UI kit row and the table of versions, 9.3.1), so S2 needs no new row; S2 checks the row against the version it installs.
4. **Lists use the keyset paging and filters of the API conventions**: `limit`, `cursor`, `sort`, `filter` as the generated client types them; a list component takes the query and renders the page with "more" (no page numbers).
5. **Optimistic concurrency and idempotency are built into the pages**: every change sends `If-Match` from the loaded resource's `version` (the typed client makes leaving it out a compile error, so a `428` can only come from a bug and is shown as a generic "reload and try again" problem alert with the trace id); a `412` shows "someone changed this, reload" with a reload button that keeps the user's input; every create sends an `Idempotency-Key` generated once per form and reused on retry.
6. **Money is shown with the invoice's currency and two decimals, never computed in the browser.** Totals come from the backend's preview and the invoice itself; after any change of a line (add, edit, delete) the editor reloads the totals from the backend and shows nothing computed locally in between; the browser formats (`Intl.NumberFormat`) and never rounds or sums.
7. **Printing** shows the backend's HTML print page of a confirmed invoice (`GET /invoices/{id}/print`), fetched through the client with the session token (the platform has no print-only token yet; a short-lived one is a recorded open question), inside an `<iframe sandbox>` **without `allow-scripts` and without `allow-same-origin`**, from a `blob:` URL, so nothing in that HTML can run script or reach the application's session storage; the Print button calls `print()` on the iframe window only after the user clicks it. The page does no layout of its own. The backend host also sends a strict Content-Security-Policy on the print response (open question 27, planned in S0), so the isolation does not rest on one side only.
8. **Translations** in English and Czech in each package (`messages/en.json`, `cs.json`, ICU through the shell's translator). The shell does not yet let a module add messages to its translator; S2 adds `registerMessages(language, catalog)` (names are prefixed with the module name, a clash throws) and the module registration of S3 and S4 calls it. Error codes are shown with the backend's localized `detail`; the screens add no text for them.
9. **Access**: a menu entry, a route and every button follow the permissions of the backend manifest through `usePermission()`; a user without a permission does not see the control, and a call that is refused anyway shows the problem.

## Pull requests, in order

Each is small, has component tests (Vitest, jsdom) and passes CI; the end-to-end job grows with the slices.

| # | Repo | Content |
|---|---|---|
| S0 | eolent-dotnet | `samples/erp` (with the strict Content-Security-Policy on the print response): a host with Parties and Invoicing, its golden OpenAPI (CI drift check), the fixtures for its test principals, a Docker/compose entry used by the e2e job, and a seed endpoint or script that creates a tenant with a seller, tax rates, a unit and two companies for the end-to-end tests. |
| S1 | eolent-react | The second description `erp.v1.json` and its generated types, the generic `createClient`, the second drift check, AGENTS.md; the check for the enums and schemas the screens need (the gate above). The first description and its checks do not change. |
| S2 | eolent-react | `@eolent/ui` additions the screens need, each with tests: Textarea, Select (native), Badge, Tabs, Alert, Pagination ("more"), Dialog (native), FormField (label, error, help), and a DataTable on TanStack Table (with its ADR row). Plus shared helpers that the screen packages import, so they are **public** exports of `@eolent/shell` (a documented `@eolent/shell/data` entry point, with a dependency on `@eolent/api-client` and `@eolent/core` the shell already has): `useList` (keyset paging with filters), `useResource` (load, version, reload), `useChange` (If-Match, 412 handling, Idempotency-Key), `fieldErrors(problem)`. |
| S3 | eolent-react | `@eolent/parties`: companies (list with search and state filter, create, edit, addresses with the primary one, deactivate and reactivate, erase with a typed confirmation), people (the same), relationship names (list, create, edit, starting set), memberships (list, create, end, reopen, hierarchy view). Module registration, menu, English and Czech. |
| S4 | eolent-react | `@eolent/invoicing` catalog: sellers (profile, bank accounts with default, series with the number format and a live example of the next number), tax rates, units, products, customer groups, customer settings (of a company, shown from the company page), price lists with prices. |
| S5 | eolent-react | `@eolent/invoicing` invoices: list with the filters of the API (seller, customer, status, dates, number), draft editor (header, lines with the price query, preview of totals, deletes), confirm with the number shown after, duplicate, detail of a confirmed invoice with the snapshot and VAT rows, print. |
| S6 | eolent-react | The sample app registers both modules; Playwright flow against the erp host: create a company, set up the seller and rates, write and confirm an invoice, check the number in the configured format, print. Documentation: the AGENTS.md section and the module author guide's frontend part. |

## Out of scope

Bulk import screens, the legacy migration tools, reports, a rich text or PDF layout editor, offline use, and any change to the backend contracts (a gap found in a screen becomes a backend pull request in its own right with its own plan note).

## Risks

- **The description may lack what a screen needs** (named schemas, enums of statuses; AGENTS.md says the generated types are inline). S1 checks this first and is a gate: if the enums or schemas a screen needs are missing, the backend fix (a small eolent-dotnet pull request with its own note) merges before S3 starts.
- **Size.** About 80 backend operations are used. The slices keep each pull request to one concern; if S3 to S5 run long, they split by entity group rather than by layer.
- **The e2e job needs the backend sample to build.** It already works that way for the minimal sample (secret `EOLENT_DOTNET_READ_TOKEN`); the erp host adds build time, so the job caches the NuGet packages.
