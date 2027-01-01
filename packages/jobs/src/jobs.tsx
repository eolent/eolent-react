import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ApiError } from "@eolent/api-client";
import {
  ProblemAlert,
  RecordLink,
  RecordSection,
  useCulture,
  useSelectedRecord,
  useT,
  useToast,
} from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import type { FieldSpec } from "@eolent/shell/forms";
import {
  Badge,
  Button,
  Code,
  EmptyState,
  LoadMore,
  Page,
  Section,
  Select,
  Spinner,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
  Toolbar,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { runStatuses, scopeApi, unfinished } from "./types.ts";
import type { Job, JobRun, JobScope, ScopeApi } from "./types.ts";

/** Whether a value is absent: the description marks the nullable properties as required, but a backend may leave out one that is null, so the screens treat a missing property as null. */
function none(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

/** How often a run that has not ended is read again while the page is open, in milliseconds. */
export const runRefreshInterval = 3_000;

/** A moment as the person's language writes it, with the date, in the person's own time zone; the text itself when it cannot be read as one. */
function useMoment(): (iso: string | null | undefined) => string {
  const culture = useCulture();
  return useMemo(
    () => (iso: string | null | undefined) => {
      if (iso === null || iso === undefined || iso === "") {
        return "";
      }
      const parsed = new Date(iso);
      if (Number.isNaN(parsed.getTime())) {
        return iso;
      }
      try {
        return new Intl.DateTimeFormat(culture, { dateStyle: "medium", timeStyle: "medium" }).format(parsed);
      } catch {
        return iso;
      }
    },
    [culture],
  );
}

/** The time zone of a schedule, with its calendar when it has one (a backend may leave out a calendar it does not have instead of sending null). */
function zoneOf(schedule: NonNullable<Job["schedule"]>, t: ReturnType<typeof useT>): string {
  return none(schedule.calendar) || schedule.calendar === ""
    ? schedule.timeZone
    : t("jobs.schedule.calendar", { timeZone: schedule.timeZone, calendar: schedule.calendar });
}

function Schedule(props: { readonly job: Job }): ReactNode {
  const t = useT();
  const schedule = props.job.schedule;
  if (none(schedule)) {
    return (
      <Text as="span" tone="muted">
        {t(props.job.queue === true ? "jobs.schedule.queue" : "jobs.schedule.manual")}
      </Text>
    );
  }
  return (
    <Stack direction="horizontal" gap="xs" align="center" wrap>
      <Code size="sm">{schedule.cron}</Code>
      <Text as="span" size="sm" tone="muted">
        {zoneOf(schedule, t)}
      </Text>
    </Stack>
  );
}

function StatusBadge(props: { readonly status: string }): ReactNode {
  const t = useT();
  const known = (runStatuses as readonly string[]).includes(props.status);
  const variant =
    props.status === "succeeded"
      ? "success"
      : props.status === "failed"
        ? "destructive"
        : props.status === "skipped"
          ? "secondary"
          : "outline";
  return <Badge variant={variant}>{known ? t(`jobs.status.${props.status}`) : props.status}</Badge>;
}

function nameOf(job: Job): string {
  return none(job.displayName) || job.displayName === "" ? job.name : job.displayName;
}

/** The jobs of the tenant (the tenant's own runs of `perTenant` and `boundTenant` jobs), for `/jobs` and `/jobs/<name>`. */
export function TenantJobsPage(): ReactNode {
  return <JobsPage scope="tenant" />;
}

/** The host's jobs, for host operators, for `/host-jobs` and `/host-jobs/<name>`. */
export function HostJobsPage(): ReactNode {
  return <JobsPage scope="host" />;
}

/**
 * The jobs of a scope: each with its schedule as written, its next occurrence in the reader's time zone and whether it is paused; the job that is open (`<base>/<name>`, so it can be linked and reloaded) shows its
 * runs, newest first, and the actions the caller may take: _Run now_ when the backend says the caller may start it (`canBeStarted`), _Pause_ and _Resume_ with the scope's permission. A queued job (`queue`) has entries
 * instead of a schedule: each run shows its key, and a caller the backend says may run failed entries again (`canRetry`) gets _Run again_ on a failed one and _Run all failed again_ on the job.
 */
export function JobsPage(props: { readonly scope: JobScope }): ReactNode {
  const t = useT();
  const moment = useMoment();
  const client = useClient();
  const api = useMemo(() => scopeApi(client, props.scope), [client, props.scope]);
  const [selected, setSelected] = useSelectedRecord(api.base);
  const { result, reload } = useResource((signal) => api.jobs(signal), [api]);
  const jobs = result.state === "done" ? result.value.items : [];
  const open = jobs.find((job) => job.name === selected);
  return (
    <Page
      title={t(`jobs.title.${props.scope}`)}
      detail={
        selected === undefined || result.state !== "done" ? null : open === undefined ? (
          <Section title={selected}>
            <Text size="base" tone="muted">
              {t("jobs.notFound")}
            </Text>
          </Section>
        ) : (
          <JobDetail
            key={open.name}
            api={api}
            job={open}
            onChanged={reload}
            onClose={() => {
              setSelected(undefined);
            }}
          />
        )
      }
    >
      <Text size="base" tone="muted">
        {t(`jobs.help.${props.scope}`)}
      </Text>
      {result.state === "loading" ? <Spinner label={t("shell.loading")} /> : null}
      {result.state === "failed" ? <ProblemAlert problem={result.problem} onRetry={reload} /> : null}
      {result.state === "done" && jobs.length === 0 ? <EmptyState>{t("jobs.none")}</EmptyState> : null}
      {jobs.length === 0 ? null : (
        <Table aria-label={t(`jobs.title.${props.scope}`)}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("jobs.field.name")}</TableHead>
              <TableHead>{t("jobs.field.schedule")}</TableHead>
              <TableHead>{t("jobs.field.next")}</TableHead>
              <TableHead>{t("jobs.field.state")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobs.map((job) => (
              <TableRow key={job.name} aria-selected={job.name === selected}>
                <TableCell>
                  <RecordLink
                    base={api.base}
                    id={job.name}
                    variant="ghost"
                    size="sm"
                    onSelect={() => {
                      setSelected(job.name);
                    }}
                  >
                    {nameOf(job)}
                  </RecordLink>
                </TableCell>
                <TableCell>
                  <Schedule job={job} />
                </TableCell>
                <TableCell>{job.paused ? "" : moment(job.nextOccurrenceAt)}</TableCell>
                <TableCell>
                  {job.paused ? <Badge variant="secondary">{t("jobs.state.paused")}</Badge> : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Page>
  );
}

/** A job with its schedule as plain properties, which the fields of a `RecordSection` name. */
type JobRecord = Job & {
  readonly cron: string;
  readonly next: string | undefined;
  readonly state: string;
};

function JobDetail(props: {
  readonly api: ScopeApi;
  readonly job: Job;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const { api } = props;
  const { name } = props.job;
  const toasts = useToast();
  const fields = useCallback(
    (job: JobRecord): readonly FieldSpec[] => [
      ...(job.paused
        ? [
            {
              name: "state",
              label: t("jobs.field.state"),
              display: "badge",
              readOnly: true,
              options: [{ value: "paused", label: t("jobs.state.paused") }],
            } as const,
          ]
        : []),
      { name: "name", label: t("jobs.field.id"), display: "code", readOnly: true },
      none(job.schedule)
        ? {
            name: "cron",
            label: t("jobs.field.schedule"),
            readOnly: true,
            // A value with options, so the text follows a change of the language: the record itself is not loaded again for that.
            options: [
              { value: "manual", label: t("jobs.schedule.manual") },
              { value: "queue", label: t("jobs.schedule.queue") },
            ],
          }
        : {
            name: "cron",
            label: t("jobs.field.schedule"),
            display: "code",
            readOnly: true,
            help: zoneOf(job.schedule, t),
          },
      // A queued job has no next time: its entries run as they are added.
      ...(job.queue === true && !job.paused
        ? []
        : [
            {
              name: "next",
              label: t("jobs.field.next"),
              readOnly: true,
              ...(job.paused ? {} : ({ display: "datetime" } as const)),
            },
          ]),
      ...(none(job.description) || job.description === ""
        ? []
        : [{ name: "description", label: t("jobs.field.description"), readOnly: true, wide: true }]),
    ],
    [t],
  );
  return (
    <RecordSection<JobRecord>
      // A job has no read of one: the list is short, so it is read again and the job taken from it.
      load={async (signal) => {
        const job = (await api.jobs(signal)).items.find((candidate) => candidate.name === name);
        if (job === undefined) {
          throw new ApiError({
            type: "about:blank",
            title: t("jobs.notFound"),
            status: 404,
            code: "Eolent.NotFound",
            traceId: "",
          });
        }
        return {
          ...job,
          cron: none(job.schedule) ? (job.queue === true ? "queue" : "manual") : job.schedule.cron,
          next: job.paused ? t("jobs.state.paused") : (job.nextOccurrenceAt ?? undefined),
          state: job.paused ? "paused" : "active",
        };
      }}
      title={nameOf}
      fields={fields}
      stateField="state"
      actions={[
        {
          id: "run",
          label: t("jobs.action.run"),
          shown: (job) => job.canBeStarted,
          run: (_, key) => api.run(name, key),
          success: t("jobs.action.run.done"),
        },
        {
          id: "pause",
          label: t("jobs.action.pause"),
          permission: api.manage,
          shown: (job) => (!none(job.schedule) || job.queue === true) && !job.paused,
          run: () => api.pause(name),
          success: t(props.job.queue === true ? "jobs.action.pause.queueDone" : "jobs.action.pause.done"),
        },
        {
          id: "resume",
          label: t("jobs.action.resume"),
          permission: api.manage,
          shown: (job) => (!none(job.schedule) || job.queue === true) && job.paused,
          run: () => api.resume(name),
          success: t(props.job.queue === true ? "jobs.action.resume.queueDone" : "jobs.action.resume.done"),
        },
        ...(api.retryFailed === undefined
          ? []
          : [
              {
                id: "retryFailed",
                label: t("jobs.action.retryFailed"),
                shown: (job: JobRecord) => job.queue === true && job.canRetry === true,
                run: () => api.retryFailed?.(name) ?? Promise.resolve(undefined),
                // The toast says how many entries were queued, which only the answer knows.
                success: null,
                then: (result: unknown) => {
                  const { count } = result as { readonly count: number | string };
                  toasts.notify(t("jobs.action.retryFailed.done", { count: Number(count) }), "success");
                },
              },
            ]),
      ]}
      related={[
        {
          id: "runs",
          title: t("jobs.runs.title"),
          permission: api.read,
          render: (job) => <Runs api={api} job={job} />,
        },
      ]}
      onChanged={props.onChanged}
      onClose={props.onClose}
    />
  );
}

/** The runs of a job, newest first, with a filter by status; loaded again when the job was read again (after _Run now_ the new run is in it). */
function Runs(props: { readonly api: ScopeApi; readonly job: Job }): ReactNode {
  const t = useT();
  const { api, job } = props;
  const [status, setStatus] = useState("");
  const runs = useList((cursor, signal) => api.runs(job.name, status, cursor, signal), [api, job, status]);
  const queued = job.queue === true;
  const canRetry = queued && job.canRetry === true && api.retry !== undefined;
  return (
    <Stack>
      <Toolbar>
        <Select
          aria-label={t("jobs.runs.filter")}
          maxWidth="sm"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
          }}
        >
          <option value="">{t("jobs.runs.anyStatus")}</option>
          {runStatuses.map((value) => (
            <option key={value} value={value}>
              {t(`jobs.status.${value}`)}
            </option>
          ))}
        </Select>
      </Toolbar>
      {runs.problem === undefined ? null : <ProblemAlert problem={runs.problem} onRetry={runs.reload} />}
      {!runs.loading && runs.problem === undefined && runs.items.length === 0 ? (
        <EmptyState>{t(status === "" ? "jobs.runs.none" : "jobs.runs.empty")}</EmptyState>
      ) : null}
      {runs.items.length === 0 ? null : (
        <Table aria-label={t("jobs.runs.title")}>
          <TableHeader>
            <TableRow>
              <TableHead>{t(queued ? "jobs.run.addedAt" : "jobs.run.scheduledAt")}</TableHead>
              <TableHead>{t("jobs.run.status")}</TableHead>
              <TableHead>{t(queued ? "jobs.run.key" : "jobs.run.trigger")}</TableHead>
              <TableHead>{t("jobs.run.attempt")}</TableHead>
              <TableHead>{t("jobs.run.startedAt")}</TableHead>
              <TableHead>{t("jobs.run.finishedAt")}</TableHead>
              <TableHead>{t("jobs.run.error")}</TableHead>
              {canRetry ? <TableHead>{t("jobs.run.actions")}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {runs.items.map((run) => (
              // Keyed by the status too: a reload that answers a newer state of the same run replaces the row's own copy.
              <RunRow
                key={`${run.id}:${run.status}:${String(run.attempt)}`}
                api={api}
                run={run}
                queued={queued}
                canRetry={canRetry}
              />
            ))}
          </TableBody>
        </Table>
      )}
      <LoadMore
        hasMore={runs.hasMore}
        loading={runs.loading}
        onMore={runs.more}
        label={t("jobs.more")}
        loadingLabel={t("shell.loading")}
      />
    </Stack>
  );
}

/** One run; a run that has not ended is read again every few seconds until it does, so the row follows it without the list being loaded again. */
function RunRow(props: {
  readonly api: ScopeApi;
  readonly run: JobRun;
  readonly queued: boolean;
  readonly canRetry: boolean;
}): ReactNode {
  const t = useT();
  const moment = useMoment();
  const [run, setRun] = useState(props.run);
  const { api } = props;
  const pending = unfinished.includes(run.status);
  const change = useChange();
  const runAgain = (): void => {
    void change
      .run(async () => api.retry?.(run.id), { success: t("jobs.action.retry.done"), failure: "toast" })
      .then((again) => {
        // The entry keeps its id and key; the row then follows it like any run that has not ended.
        if (again !== undefined) {
          setRun(again);
        }
      });
  };
  useEffect(() => {
    if (!pending) {
      return;
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A failed read (a network blip, a 503) schedules the next one, so one error never freezes the row; a read for a row that is gone is aborted.
    const schedule = (): void => {
      timer = setTimeout(() => {
        api.getRun(run.id, controller.signal).then(setRun, () => {
          if (!controller.signal.aborted) {
            schedule();
          }
        });
      }, runRefreshInterval);
    };
    schedule();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, run, pending]);
  return (
    <TableRow>
      <TableCell>{moment(run.scheduledAt)}</TableCell>
      <TableCell>
        <StatusBadge status={run.status} />
      </TableCell>
      <TableCell>
        {props.queued ? (
          <Code size="sm">{run.key ?? ""}</Code>
        ) : (
          t(run.trigger === "manual" ? "jobs.trigger.manual" : "jobs.trigger.schedule")
        )}
      </TableCell>
      <TableCell>{run.attempt}</TableCell>
      <TableCell>{moment(run.startedAt)}</TableCell>
      <TableCell>{moment(run.finishedAt)}</TableCell>
      <TableCell>
        {run.status === "retryWaiting" && !none(run.nextAttemptAt)
          ? t("jobs.run.nextAttempt", { at: moment(run.nextAttemptAt) })
          : (run.error ?? "")}
      </TableCell>
      {props.canRetry ? (
        <TableCell>
          {run.status === "failed" ? (
            <Button
              variant="outline"
              size="sm"
              disabled={change.pending}
              aria-label={t("jobs.action.retry.of", { key: run.key ?? "" })}
              onClick={runAgain}
            >
              {t("jobs.action.retry")}
            </Button>
          ) : null}
          {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        </TableCell>
      ) : null}
    </TableRow>
  );
}
