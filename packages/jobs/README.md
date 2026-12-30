# @eolent/jobs

The screens of the Jobs module: the background jobs of a tenant and of the host, with their schedule, their next run and their run history, and the actions a person may take: run a job now, pause and resume its schedule. It is a frontend module for the Eolent shell: it brings its routes, menu entries and permissions (the names of the backend manifest), and its texts in English and Czech.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/jobs
```

```tsx
import { JobsClientProvider, jobsMessages, jobsModule } from "@eolent/jobs";

registry.register(jobsModule());
catalog.register("jobs", jobsMessages);
// <JobsClientProvider client={client}> around the shell: the client of `createClient` from @eolent/api-client
```

The messages can also go to the translator's fallback directly (`createTranslator({ fallback: { ...jobsMessages.en } })`), as the kit's sample application does; the catalog is the usual way.

- _Run now_ is shown only when the backend says the caller may start the job (`canBeStarted`: the job declares a `runPermission` and the caller holds it); each press sends one `Idempotency-Key`, kept for a retry of that press after a failure and new after a success, so a repeated request starts one run.
- _Pause_ and _Resume_ need `Jobs.Schedules.Manage` (host: `Jobs.HostSchedules.Manage`) and are offered only for a job with a schedule.
- A run that has not ended (`queued`, `running`, `retryWaiting`) is read again every few seconds while its job is open.
- A **queued job** (`queue`) runs what the application adds, so it has no schedule and no _Run now_: its runs are its entries, each with its key, and the status filter finds the failed ones. A caller the backend says may run entries again (`canRetry`: the caller holds the job's `runPermission`) gets _Run again_ on a failed entry and _Run all failed again_ on the job; _Pause_ stops its entries from starting.
- Times are shown in the reader's time zone; the schedule keeps its own (`0 6 * * *`, `Europe/Prague`).

## API

### `@eolent/jobs`

- `JobsClientProvider` (function): Gives the screens of the module the client of the backend (`createClient` of `@eolent/api-client`: the operations of the platform modules are the same in every host).
- `MissingClientError` (class): Thrown when a screen of the module is used without its client: a wiring mistake, never "no data".
- `useClient` (function): The client of the nearest provider.
- `JobsPage` (function): The jobs of a scope (`scope`: `tenant` or `host`): each with its schedule, its next occurrence and whether it is paused; the open job (`<base>/<name>`) shows its runs, newest first, with a status filter, and the actions the caller may take.
- `TenantJobsPage` (function): `JobsPage` for the tenant's jobs (`/jobs`, `/jobs/<name>`).
- `HostJobsPage` (function): `JobsPage` for the host's jobs (`/host-jobs`, `/host-jobs/<name>`), for host operators.
- `runRefreshInterval` (value): How often a run that has not ended is read again while its job is open, in milliseconds.
- `jobsLanguages` (value): The other languages of the Jobs screens, one lazy file each (`messages.de.ts`, ...; German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese, Simplified Chinese): register with `catalog.register("jobs", { ...jobsMessages, ...jobsLanguages })`; a language is fetched when it is chosen and shows English if it cannot be.
- `jobsMessages` (value): The texts of the Jobs screens, by culture; every key starts with `jobs.` (register them with `createMessageCatalog().register("jobs", jobsMessages)`).
- `jobsModule` (function): The frontend module of Jobs: the tenant's jobs (`/jobs`, `/jobs/:id`, menu group Administration, `Jobs.Runs.Read`) and the host's (`/host-jobs`, `/host-jobs/:id`, menu group Host, `Jobs.HostRuns.Read`). Register it with `registry.register(jobsModule())`, give the shell a `JobsClientProvider`, and register `jobsMessages` in the message catalog.
- `runStatuses` (value): The statuses of a run (spec/jobs.md section 4): `queued`, `running`, `retryWaiting`, `succeeded`, `failed`, `skipped`.
- `scopeApi` (function): The operations of a scope over a client (`scopeApi(client, "host")`): the list of jobs, the runs of a job, one run, run now, pause and resume, and for the tenant run a failed entry, or all failed entries, again.
- `scopeInfo` (value): The base address of the pages and the read and manage permissions of each scope.
- `Job` (type): A job as the API shows it: its name, display name, description, tenancy, schedule (`cron`, `timeZone`, `calendar`) or none, the next occurrence, `paused`, `canBeStarted`, and for a queued job `queue` and `canRetry`.
- `JobRun` (type): One run of a job: when it was scheduled, what started it, its status, attempt, times, the error of a failed attempt, the next attempt, and for an entry of a queued job its key.
- `JobScope` (type): `"tenant" | "host"`: which jobs a page shows.
- `RunPage` (interface): One page of runs as the API answers it.
- `ScopeApi` (interface): What `scopeApi` returns.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
