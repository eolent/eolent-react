# Plan: follow-ups of the Parties and Invoicing screens

Status: proposed 2026-11-25. These are the open questions 29 to 33 of the maintainers' planning notes (rows 29 to 33 of their list of open questions) that can be done without a new decision of the owner (question 30 is looked at and left open, with the reason below). C2 (`eolent entity add`), C4 (the MCP server) and the bulk migration runner are larger and get plans of their own.

## What

| #   | Problem                                                                                                                                                                                                     | Change                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 29  | The lists of master data and of relationship names take `includeDeactivated=true`, but the OpenAPI description does not declare it, so the typed client cannot send it and the screens cast (`as never`).   | The platform lets an operation declare plain query parameters; the lists declare `includeDeactivated`. The casts go.                                                                                                                                                                                                                                                                                   |
| 30  | The generated create bodies list every property as required (each nullable), because the C# records mark every property nullable (`string?`) and the validators, not the types, say what must have a value. | **Not changed, on purpose.** The only source of truth is the validator, and the description has no way to read it: a rule from C# nullability would make every property optional, which is as wrong as the current all-required. The `as...Body` helpers stay and say so. A later plan can generate required lists from the validators (FluentValidation metadata); until then question 30 stays open. |
| 32  | The memberships screen reads the first 200 companies and people for names and selects: a tenant with more shows ids.                                                                                        | The searching `CompanyPicker` of `@eolent/invoicing` moves to `@eolent/shell/forms` as `EntityPicker` (company and person variants over one component); the memberships screen uses it, and the names of the rows are read by id.                                                                                                                                                                      |
| 33  | A line of a draft invoice cannot be changed in place.                                                                                                                                                       | An edit dialog for a line (quantity, unit price, description, tax rate) with `PATCH /invoices/{id}/lines/{lineId}`, `If-Match`, the stale notice, and the totals read again.                                                                                                                                                                                                                           |
| 31  | The reporting tree of a company is not shown.                                                                                                                                                               | A tab of the company detail that draws `GET /companies/{id}/hierarchy` as an indented list (manager above, direct reports below), for a day or the whole history.                                                                                                                                                                                                                                      |

## Access

The hierarchy tab reads `GET /companies/{id}/hierarchy`, which needs `Parties.Memberships.Read` (the tab is shown only to who holds it). Editing a line is `PATCH /invoices/{id}/lines/{lineId}`, which needs `Invoicing.Invoices.Update`, and only on a draft; the control is shown only to who holds it, and the form does not submit without it. The backend decides in every case.

## Pull requests, in order

1. **eolent-dotnet, platform:** `QueryParameter` metadata on an operation (name, type, description) that the OpenAPI writer emits; golden descriptions regenerated (`samples/minimal`, `samples/erp`); tests in `Eolent.Kernel.AspNetCore.Tests`. The Parties and Invoicing endpoints declare their `includeDeactivated`.
2. **eolent-react, client and screens (after the golden file is refreshed):** the `as never` casts for `includeDeactivated` are removed; typecheck proves the calls.
3. **eolent-react, shell and Parties:** `EntityPicker` in `@eolent/shell/forms`, the memberships screen uses it; tests for search, the chosen record kept in the list, and names of rows beyond the first page.
4. **eolent-react, Invoicing:** the line editor.
5. **eolent-react, Parties:** the hierarchy tab.

Each pull request runs the whole CI, including the end-to-end flow, which gains a step that changes a line and one that opens the hierarchy.

## Risks

- Declaring a query parameter adds it to the generated types of those operations only; the typecheck of the screens is the test, and the golden files show the diff.
- The picker is generic over the record type; the two variants keep their own labels and search fields, so the shared part stays small (search box, select, "more match" hint).
