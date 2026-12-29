# @eolent/settings

## 0.2.0-alpha.20

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.19

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.18

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.17

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.16

### Minor Changes

- Languages plan, step L4: the Settings screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese (machine drafts, unreviewed). Each language is its own lazy file (`messages.de.ts`, ...); the package exports `settingsLanguages` next to its messages, and an application registers `{ ...settingsMessages, ...settingsLanguages }`. The tests check every file against English (keys, named arguments, plural forms).

## 0.2.0-alpha.15

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.14

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.13

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.12

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.11

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.10

### Patch Changes

- One web build works against single-tenant and multi-tenant deployments (hub ADR 0017). `Access` has `tenancy` (`single` or `multi`, read from `GET /api/v1/me/access`; a missing or unknown value is `multi`, so older backends behave as before) and `isSingleTenant`, and a route, menu item, create entry or search can say `multiTenantOnly: true`: a `single` deployment never shows it. The host screens (tenants, host jobs, host settings, host webhooks) are marked, and the shell shows no tenant name in a single-tenant deployment.

## 0.2.0-alpha.9

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.8

### Patch Changes

- No change of its own; released in lockstep with `Eolent.*` 0.2.0-alpha.8.

## 0.2.0-alpha.7

### Minor Changes

- New package: the Settings screens as a frontend module for the shell: the settings of a tenant (`/settings`) and of the deployment (`/host-settings`), grouped by module, with the value that applies and whether it is set at this level; a value is changed in a dialog with a field of its type and cleared after a question. A secret setting is never shown back: its row says whether it is set and when it was changed, and _Replace_ opens an empty password field each time. English and Czech texts.
