# @eolent/webhooks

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

- Languages plan, step L4: the Webhooks screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese (machine drafts, unreviewed). Each language is its own lazy file (`messages.de.ts`, ...); the package exports `webhooksLanguages` next to its messages, and an application registers `{ ...webhooksMessages, ...webhooksLanguages }`. The tests check every file against English (keys, named arguments, plural forms).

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

### Minor Changes

- `RecordSection` in `@eolent/shell` (L2b of the record page plan): the open record of a list page in one fixed layout. The record's name with its state as a badge; its own actions, _Edit_, the destructive action and _Close_ in that order; the fields as a read view that _Edit_ turns into a form in place (only the changed fields sent, one save at a time, field errors at their fields, a move away with unsaved changes asks first); the related parts under the fields, each with its own permission. On a `412` the form keeps what was typed until the person agrees to load the current version. A record in a moving state is read again on a timer, paused while editing, and a change it sees calls `onChanged`, so the list and the record never disagree. `RecordValue` of `@eolent/shell/forms` shows one formatted value. The webhook subscriptions detail is the first screen built with it: it opens as a read view, and the subscription is changed with _Edit_.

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

- New package: the Webhooks screens as a frontend module for the shell: the webhook subscriptions of a tenant (`/webhook-subscriptions`) and of the host (`/host-webhook-subscriptions`), a new subscription with its address and event types, the signing secret shown once in a dialog that only closes when the person says it is stored (after a create and after _Rotate secret_), the open subscription changed with `If-Match` and deleted after a question, and its deliveries with a status filter and _Resend_ (the same `webhook-id`). English and Czech texts.
