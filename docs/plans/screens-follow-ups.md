# Plan: follow-ups of the Parties and Invoicing screens

Status: proposed 2026-11-25. These are the open questions 29 to 33 of the autopilot run (`strategy/autopilot-open-questions.md`) that need no decision from the owner. C2 (`eolent entity add`), C4 (the MCP server) and the bulk migration runner are larger and get plans of their own.

## What

| #   | Problem                                                                                                                                                                                                   | Change                                                                                                                                                                                                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 29  | The lists of master data and of relationship names take `includeDeactivated=true`, but the OpenAPI description does not declare it, so the typed client cannot send it and the screens cast (`as never`). | The platform lets an operation declare plain query parameters; the lists declare `includeDeactivated`. The casts go.                                                                                                                                                                                  |
| 30  | The generated create bodies list every property as required (each nullable), because the C# records have no optionality. Forms build the body with `as...Body` helpers that bypass the types.             | A create body marks as optional the properties that its validator does not require, from `[Required]`-style information the records carry (non-nullable reference types without a default are required, nullable ones are optional). The helpers stay only where a form really builds a partial body. |
| 32  | The memberships screen reads the first 200 companies and people for names and selects: a tenant with more shows ids.                                                                                      | The searching `CompanyPicker` of `@eolent/invoicing` moves to `@eolent/shell/forms` as `EntityPicker` (company and person variants over one component); the memberships screen uses it, and the names of the rows are read by id.                                                                     |
| 33  | A line of a draft invoice cannot be changed in place.                                                                                                                                                     | An edit dialog for a line (quantity, unit price, description, tax rate) with `PATCH /invoices/{id}/lines/{lineId}`, `If-Match`, the stale notice, and the totals read again.                                                                                                                          |
| 31  | The reporting tree of a company is not shown.                                                                                                                                                             | A tab of the company detail that draws `GET /companies/{id}/hierarchy` as an indented list (manager above, direct reports below), for a day or the whole history.                                                                                                                                     |

## Pull requests, in order

1. **eolent-dotnet, platform:** `QueryParameter` metadata on an operation (name, type, description) that the OpenAPI writer emits, and the optional/required rule for body types; golden descriptions regenerated (`samples/minimal`, `samples/erp`); tests in `Eolent.Kernel.AspNetCore.Tests`. The Parties and Invoicing endpoints declare their `includeDeactivated`.
2. **eolent-react, client and screens (after the golden file is refreshed):** the casts and most `as...Body` helpers are removed; typecheck proves the bodies.
3. **eolent-react, shell and Parties:** `EntityPicker` in `@eolent/shell/forms`, the memberships screen uses it; tests for search, the chosen record kept in the list, and names of rows beyond the first page.
4. **eolent-react, Invoicing:** the line editor.
5. **eolent-react, Parties:** the hierarchy tab.

Each pull request runs the whole CI, including the end-to-end flow, which gains a step that changes a line and one that opens the hierarchy.

## Risks

- A change of the required/optional rule changes the generated types of every create body: the typecheck of the screens is the test, and the golden files show the diff.
- The picker is generic over the record type; the two variants keep their own labels and search fields, so the shared part stays small (search box, select, "more match" hint).
