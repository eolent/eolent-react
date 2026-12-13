# @eolent/jobs

## 0.2.0-alpha.9

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.8

### Patch Changes

- No change of its own; released in lockstep with `Eolent.*` 0.2.0-alpha.8.

## 0.2.0-alpha.7

### Minor Changes

- New package: the Jobs screens as a frontend module for the shell: the background jobs of a tenant (`/jobs`) and of the host (`/host-jobs`), with their schedule, the next run in the reader's time zone and the paused state; the open job at `/jobs/<name>` with its runs, newest first, filtered by status, read again until a run ends; _Run now_ with an `Idempotency-Key` when the backend says the caller may start the job, _Pause_ and _Resume_ with the permission. English and Czech texts.
