# Plan: the kernel's own test bench (step 4 of "Parties and Invoicing out of the kernel")

> Note (2026-12-11): `apps/erp-sample`, `packages/parties`, `packages/invoicing` and the `e2e:erp` runs named below were deleted from this repository (add-ons out of the kernel, step 6). The modules are in `eolent-parties-react` and `eolent-invoicing-react`, and their sample application in `eolent-erp-sample-react`. This plan is kept as written.

Status: accepted (KB1 decided by David on 2026-12-10). This is the design of step 4 of `ADD-ONS-OUT-OF-KERNEL-PLAN.md` (strategy repository, section 4). It spans this repository and `eolent-dotnet`. Steps 5 and 6 (the ERP sample repositories, deleting the frozen copies) wait for it.

## Why

Today three things are tested only through `apps/erp-sample`, which step 6 deletes:

- the kernel's own screens: identity, tenants (with a host operator), audit, sign-in and the DataGrid address test;
- the kit with an application that has relationships between records (what Parties exercised);
- the same two with the plain proof kit in place of `@eolent/ui` (`e2e:plain-ui:erp`).

**Done when** each feature below has a passing test in `apps/sample` against `samples/minimal`, and no kernel screen is tested only through `apps/erp-sample`.

## What `apps/sample` has today

The shell, a widgets list, a hand-written audit page, and the `jobs`, `settings` and `webhooks` screens. It does not register `identityModule()`, `tenantsModule()` or `auditModule()`.

## Design

### 1. Backend: a bench module in `samples/minimal`, off by default

`@eolent/api-client` publishes types generated from `samples/minimal/openapi.v1.json`. Test entities added to that description would reach every user of the package, which the parent plan rules out ("never published").

So the test entities live in a second module, **`gadgets`**, which `samples/minimal` loads only when `EOLENT_SAMPLE_BENCH=1`:

- without the variable the host is as today: the same OpenAPI golden file, the same conformance run, the same manifests;
- with it, the host also maps `/api/v1/gadgets…`, loads `modules/gadgets.module.json`, and gives the fixture users its permissions;
- its description is kept as a second golden file, `samples/minimal/openapi.bench.v1.json`, checked in CI (with the manifest check) on a run with the variable set;
- the same variable grants the host operator of the fixtures the `Tenants.Tenants.*` permissions the tenants screens need (as `samples/erp` does). Conformance runs without it, so its permission expectations do not change.

Generic names, no business meaning.

**Who sets the variable.** `EOLENT_SAMPLE_BENCH=1` is the one switch for both the `gadgets` module and the host operator's tenant permissions.

- This repository's `e2e` and `screenshots` jobs start `samples/minimal` with it set, so every `sample` test, including the plain-proof-kit run against the same host, sees the bench. A developer running those tests locally sets it too.
- `eolent-dotnet`'s conformance run, its OpenAPI golden check, its paging check and the external grants run start the host **without** it. Only the new bench golden check starts a second host with it.
- The existing `sample` screenshots change in pull request 3 (identity, tenants and audit registered, the hand-written audit page gone) and again in pull request 4, when the gadget menu entry appears.

### 2. The shapes the bench needs

| Shape (parent plan 4.2)                  | In the bench                                                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| record route                             | a gadget has its own address, `/gadgets/:id`, with tabs                                                              |
| two-column form                          | the gadget's edit form                                                                                               |
| entity picker                            | choosing a gadget's parent, and the widget of a link                                                                 |
| hierarchy tab                            | gadgets have a parent; the tab shows the tree; a cycle is refused                                                    |
| dated relation with a history toggle     | a gadget–widget link with `validFrom` / `validTo`; ended links show only with history on                             |
| create menu                              | "New gadget" and "New link" from one menu                                                                            |
| confirm-destructive                      | deactivating a gadget and ending a link ask first                                                                    |
| unsaved-changes guard                    | leaving an edited form asks first                                                                                    |
| ISO suggestions                          | a gadget has a country code and a currency code with suggestions                                                     |
| violation that asks a follow-up question | a second gadget with the same name is refused with a code; the screen asks, and the repeat carries `confirmDistinct` |

### 3. Frontend: `apps/sample`

- Registers `identityModule()`, `tenantsModule()` and `auditModule()`; the hand-written audit page goes.
- Gets a `gadgets` module of its own (screens written in the app, drawing only with `@eolent/ui`), typed from `apps/sample/openapi/bench.v1.json`, a copy of the backend's bench golden file. The types are not exported by any package. CI diffs the copy, as it already does for `v1.json` and `erp.v1.json`.

### 4. Tests

- **Moved** from the `erp` project to the `sample` project: the screenshots of sign-in, users, roles, tenants and audit logs, and the "audit sort and filter stay in the address" test. The baselines change because the app is different; the review is "same screens, new app". `erp.shots.ts` keeps only the Parties and Invoicing pages.
- **Added**: one end-to-end test per row of the table above, and screenshots of the gadget pages.
- The plain-proof-kit run covers the `sample` tests, so it keeps working after the ERP sample goes.

## Pull requests, one at a time

1. This plan.
2. `eolent-dotnet`: the `gadgets` module, the host operator, the bench golden file and its CI run.
3. `eolent-react`: register identity, tenants and audit in `apps/sample`; move the screenshots and the address test. No new tests; the screens and menu of `apps/sample` change, so its baselines are regenerated.
4. `eolent-react`: the gadget screens, with end-to-end tests and screenshots.

## Decisions

| #   | Question                                                                                                               | Decision                                                                                                                                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| KB1 | The parent plan says "`widgets` grows". Grow `widgets` itself, or add a `gadgets` module behind `EOLENT_SAMPLE_BENCH`? | **A `gadgets` module behind the variable** (David, 2026-12-10): `widgets` is in the published client types and in the conformance run, and both stay unchanged |
