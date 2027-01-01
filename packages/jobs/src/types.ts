import type { Client, paths } from "@eolent/api-client";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;

/** A job as the API shows it (`GET /api/v1/jobs`, `GET /api/v1/host-jobs`): its schedule, its next occurrence, whether its schedule is paused and whether the caller may start it. */
export type Job = JsonBody<paths["/api/v1/jobs"]["get"]>["items"][number];

/** One run of a job (`GET /api/v1/job-runs`, `GET /api/v1/host-job-runs`). */
export type JobRun = JsonBody<paths["/api/v1/job-runs/{jobRunId}"]["get"]>;

/** Which jobs a page shows: the tenant's (`perTenant` and `boundTenant` jobs, in the current tenant) or the host's (`host` jobs, for host operators). */
export type JobScope = "tenant" | "host";

/** The statuses of a run (spec/jobs.md section 4). */
export const runStatuses = ["queued", "running", "retryWaiting", "succeeded", "failed", "skipped"] as const;

/** Statuses of a run that has not ended: the page reads its runs again while one is in such a state. */
export const unfinished: readonly string[] = ["queued", "running", "retryWaiting"];

/** The page of runs that the API answers. */
export interface RunPage {
  readonly items: readonly JobRun[];
  readonly nextCursor: string | null;
}

/** What a scope reads and changes: the base address of its pages, its permissions and its operations. The tenant and the host operations have the same shapes and differ in their paths and permissions. */
export interface ScopeApi {
  readonly base: string;
  readonly read: string;
  readonly manage: string;
  readonly jobs: (signal: AbortSignal) => Promise<{ readonly items: readonly Job[] }>;
  readonly runs: (
    job: string,
    status: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ) => Promise<RunPage>;
  readonly getRun: (id: string, signal: AbortSignal) => Promise<JobRun>;
  readonly run: (job: string, idempotencyKey: string) => Promise<JobRun>;
  readonly pause: (job: string) => Promise<Job>;
  readonly resume: (job: string) => Promise<Job>;
  /** Runs a failed entry of a queued job again; only the tenant scope has it, a queued job is always of a tenant. */
  readonly retry?: (id: string) => Promise<JobRun>;
  /** Runs every failed entry of a queued job again and answers how many it queued; only the tenant scope has it. */
  readonly retryFailed?: (job: string) => Promise<{ readonly count: number | string }>;
}

/** The paths and permissions of each scope, in one place: the pages take the scope and never name a path themselves. */
export const scopeInfo: Readonly<Record<JobScope, { base: string; read: string; manage: string }>> = {
  tenant: { base: "/jobs", read: "Jobs.Runs.Read", manage: "Jobs.Schedules.Manage" },
  host: { base: "/host-jobs", read: "Jobs.HostRuns.Read", manage: "Jobs.HostSchedules.Manage" },
};

/** The operations of a scope over a client. */
export function scopeApi(client: Client, scope: JobScope): ScopeApi {
  const query = (cursor: string | undefined) => ({ limit: 25, ...(cursor === undefined ? {} : { cursor }) });
  const filter = (job: string, status: string) => ({ job, ...(status === "" ? {} : { status }) });
  if (scope === "host") {
    return {
      ...scopeInfo.host,
      jobs: (signal) => client.get("/api/v1/host-jobs", { signal }),
      runs: (job, status, cursor, signal) =>
        client.get("/api/v1/host-job-runs", {
          query: query(cursor),
          sort: ["-scheduledAt"],
          filter: filter(job, status),
          signal,
        }),
      getRun: (id, signal) =>
        client.get("/api/v1/host-job-runs/{hostJobRunId}", { path: { hostJobRunId: id }, signal }),
      run: (job, key) =>
        client.post("/api/v1/host-jobs/{jobName}/actions/run", {
          path: { jobName: job },
          headers: { "Idempotency-Key": key },
        }),
      pause: (job) => client.post("/api/v1/host-jobs/{jobName}/actions/pause", { path: { jobName: job } }),
      resume: (job) => client.post("/api/v1/host-jobs/{jobName}/actions/resume", { path: { jobName: job } }),
    };
  }
  return {
    ...scopeInfo.tenant,
    jobs: (signal) => client.get("/api/v1/jobs", { signal }),
    runs: (job, status, cursor, signal) =>
      client.get("/api/v1/job-runs", {
        query: query(cursor),
        sort: ["-scheduledAt"],
        filter: filter(job, status),
        signal,
      }),
    getRun: (id, signal) => client.get("/api/v1/job-runs/{jobRunId}", { path: { jobRunId: id }, signal }),
    run: (job, key) =>
      client.post("/api/v1/jobs/{jobName}/actions/run", {
        path: { jobName: job },
        headers: { "Idempotency-Key": key },
      }),
    pause: (job) => client.post("/api/v1/jobs/{jobName}/actions/pause", { path: { jobName: job } }),
    resume: (job) => client.post("/api/v1/jobs/{jobName}/actions/resume", { path: { jobName: job } }),
    retry: (id) => client.post("/api/v1/job-runs/{jobRunId}/actions/retry", { path: { jobRunId: id } }),
    retryFailed: (job) =>
      client.post("/api/v1/jobs/{jobName}/actions/retry-failed", { path: { jobName: job } }),
  };
}
