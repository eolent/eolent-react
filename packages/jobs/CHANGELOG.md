# @eolent/jobs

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

- Languages plan, step L4: the Jobs screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese (machine drafts, unreviewed). Each language is its own lazy file (`messages.de.ts`, ...); the package exports `jobsLanguages` next to its messages, and an application registers `{ ...jobsMessages, ...jobsLanguages }`. The tests check every file against English (keys, named arguments, plural forms).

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

- The open job is a `RecordSection` (record page plan, L2d), for the tenant's and the host's jobs: _Paused_ beside the name, _Run now_, _Pause_ and _Resume_ in the header, the runs as a related part. A refused action is an error toast, and what pausing and resuming do is said in their toasts instead of beside the buttons; the texts `jobs.close` and `jobs.action.*.help` are gone. In `@eolent/shell`, each action of a `RecordSection` has an idempotency key of its own, kept for a retry after a failure and renewed after a success: before, a second press after a success sent the key of the first, so the backend answered with the first result and did nothing.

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

- New package: the Jobs screens as a frontend module for the shell: the background jobs of a tenant (`/jobs`) and of the host (`/host-jobs`), with their schedule, the next run in the reader's time zone and the paused state; the open job at `/jobs/<name>` with its runs, newest first, filtered by status, read again until a run ends; _Run now_ with an `Idempotency-Key` when the backend says the caller may start the job, _Pause_ and _Resume_ with the permission. English and Czech texts.
