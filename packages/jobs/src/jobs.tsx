import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, RecordLink, useCulture, useSelectedRecord, useT } from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import {
  ActionRow,
  Badge,
  Button,
  Code,
  Detail,
  DetailList,
  EmptyState,
  Heading,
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

function Schedule(props: { readonly job: Job }): ReactNode {
  const t = useT();
  const schedule = props.job.schedule;
  if (none(schedule)) {
    return (
      <Text as="span" tone="muted">
        {t("jobs.schedule.manual")}
      </Text>
    );
  }
  return (
    <Stack direction="horizontal" gap="xs" align="center" wrap>
      <Code size="sm">{schedule.cron}</Code>
      <Text as="span" size="sm" tone="muted">
        {/* A backend may leave out a calendar it does not have instead of sending null. */}
        {none(schedule.calendar) || schedule.calendar === ""
          ? schedule.timeZone
          : t("jobs.schedule.calendar", { timeZone: schedule.timeZone, calendar: schedule.calendar })}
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
 * runs, newest first, and the actions the caller may take: _Run now_ when the backend says the caller may start it (`canBeStarted`), _Pause_ and _Resume_ with the scope's permission.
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

function JobDetail(props: {
  readonly api: ScopeApi;
  readonly job: Job;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const moment = useMoment();
  const { api, job } = props;
  const [status, setStatus] = useState("");
  const runs = useList(
    (cursor, signal) => api.runs(job.name, status, cursor, signal),
    [api, job.name, status],
  );
  return (
    <Section
      title={
        <>
          {nameOf(job)} {job.paused ? <Badge variant="secondary">{t("jobs.state.paused")}</Badge> : null}
        </>
      }
      actions={
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("jobs.close")}
        </Button>
      }
    >
      <DetailList columns={{ sm: 2 }} gap="md">
        <Detail label={t("jobs.field.id")}>
          <Code>{job.name}</Code>
        </Detail>
        <Detail label={t("jobs.field.schedule")}>
          <Schedule job={job} />
        </Detail>
        <Detail label={t("jobs.field.next")}>
          {job.paused ? t("jobs.state.paused") : moment(job.nextOccurrenceAt)}
        </Detail>
        {none(job.description) || job.description === "" ? null : (
          <Detail label={t("jobs.field.description")}>{job.description}</Detail>
        )}
      </DetailList>
      <Stack gap="md">
        {job.canBeStarted ? <RunNow api={api} job={job} onStarted={runs.reload} /> : null}
        {none(job.schedule) ? null : (
          <Allowed permission={api.manage}>
            <PauseResume api={api} job={job} onChanged={props.onChanged} />
          </Allowed>
        )}
      </Stack>
      <Heading level={3} size="base" weight="semibold">
        {t("jobs.runs.title")}
      </Heading>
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
              <TableHead>{t("jobs.run.scheduledAt")}</TableHead>
              <TableHead>{t("jobs.run.status")}</TableHead>
              <TableHead>{t("jobs.run.trigger")}</TableHead>
              <TableHead>{t("jobs.run.attempt")}</TableHead>
              <TableHead>{t("jobs.run.startedAt")}</TableHead>
              <TableHead>{t("jobs.run.finishedAt")}</TableHead>
              <TableHead>{t("jobs.run.error")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {runs.items.map((run) => (
              // Keyed by the status too: a reload that answers a newer state of the same run replaces the row's own copy.
              <RunRow key={`${run.id}:${run.status}:${String(run.attempt)}`} api={api} run={run} />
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
    </Section>
  );
}

/** One run; a run that has not ended is read again every few seconds until it does, so the row follows it without the list being loaded again. */
function RunRow(props: { readonly api: ScopeApi; readonly run: JobRun }): ReactNode {
  const t = useT();
  const moment = useMoment();
  const [run, setRun] = useState(props.run);
  const { api } = props;
  const pending = unfinished.includes(run.status);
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
      <TableCell>{t(run.trigger === "manual" ? "jobs.trigger.manual" : "jobs.trigger.schedule")}</TableCell>
      <TableCell>{run.attempt}</TableCell>
      <TableCell>{moment(run.startedAt)}</TableCell>
      <TableCell>{moment(run.finishedAt)}</TableCell>
      <TableCell>
        {run.status === "retryWaiting" && !none(run.nextAttemptAt)
          ? t("jobs.run.nextAttempt", { at: moment(run.nextAttemptAt) })
          : (run.error ?? "")}
      </TableCell>
    </TableRow>
  );
}

/** _Run now_: one `Idempotency-Key` per intention, the same for a retry of it after a failure, a new one after a success. */
function RunNow(props: {
  readonly api: ScopeApi;
  readonly job: Job;
  readonly onStarted: () => void;
}): ReactNode {
  const t = useT();
  const change = useChange();
  return (
    <Stack gap="sm">
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <ActionRow help={t("jobs.action.run.help")}>
        <Button
          disabled={change.pending}
          onClick={() => {
            void change
              .run((key) => props.api.run(props.job.name, key), {
                create: true,
                success: t("jobs.action.run.done"),
              })
              .then((run) => {
                if (run !== undefined) {
                  props.onStarted();
                }
              });
          }}
        >
          {t("jobs.action.run")}
        </Button>
      </ActionRow>
    </Stack>
  );
}

function PauseResume(props: {
  readonly api: ScopeApi;
  readonly job: Job;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const change = useChange();
  const { paused } = props.job;
  return (
    <Stack gap="sm">
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <ActionRow help={t(paused ? "jobs.action.resume.help" : "jobs.action.pause.help")}>
        <Button
          variant="outline"
          disabled={change.pending}
          onClick={() => {
            void change
              .run(() => (paused ? props.api.resume(props.job.name) : props.api.pause(props.job.name)), {
                success: t(paused ? "jobs.action.resume.done" : "jobs.action.pause.done"),
              })
              .then((job) => {
                if (job !== undefined) {
                  props.onChanged();
                }
              });
          }}
        >
          {t(paused ? "jobs.action.resume" : "jobs.action.pause")}
        </Button>
      </ActionRow>
    </Stack>
  );
}
