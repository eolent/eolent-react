import type { ReactNode } from "react";
import { usePermission } from "@eolent/core/react";
import {
  ProblemAlert,
  RecordLink,
  recordPath,
  useCulture,
  useSearchState,
  useSelectedRecord,
  useT,
} from "@eolent/shell";
import { useList, useResource } from "@eolent/shell/data";
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  LoadMore,
  Select,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { asEntry } from "./types.ts";
import type { AuditActor, AuditEntry } from "./types.ts";

const outcomes = ["succeeded", "denied"] as const;
const kinds = ["create", "update", "delete", "restore", "action", "read", "tenantSwitch"] as const;

/** The filters of the list, as they are kept in the address. */
const empty = {
  from: "",
  to: "",
  outcome: "",
  kind: "",
  operation: "",
  resourceType: "",
  resourceId: "",
  actorId: "",
  traceId: "",
};

/**
 * The instant of a `datetime-local` value (the person's own time zone) as the ISO text the API filters by, or undefined when it is not a date. The field has a precision of a minute, so `end` makes it the last
 * millisecond of that minute: an upper bound then includes the whole minute the person chose.
 */
function isoOf(local: string, end = false): string | undefined {
  const parsed = new Date(local);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }
  return new Date(parsed.getTime() + (end ? 59_999 : 0)).toISOString();
}

/** A moment as the person's language writes it, to the second; the text itself when it cannot be read as one. */
function useMoment(): (iso: string) => string {
  const culture = useCulture();
  return (iso) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
      return iso;
    }
    try {
      return new Intl.DateTimeFormat(culture, { dateStyle: "medium", timeStyle: "medium" }).format(parsed);
    } catch {
      return iso;
    }
  };
}

/** A value of a change set as text: a text as it is, anything else as JSON. */
function show(value: unknown): string {
  if (value === undefined) {
    return "";
  }
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** Who acted: the kind, and the id when there is one, as a link to the user when the viewer may read users. */
function Actor(props: { readonly actor: AuditActor }): ReactNode {
  const t = useT();
  const mayReadUsers = usePermission("Identity.Users.Read");
  const { actor } = props;
  if (actor.id === undefined) {
    return (
      <span>
        {actor.type === "system" || actor.type === undefined ? t("audit.actor.system") : actor.type}
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span className="text-xs uppercase tracking-wide text-muted-foreground">{actor.type}</span>
      {actor.type === "user" && mayReadUsers ? (
        // A plain link to the user's page (the address of a record is `/users/<id>`): the audit page's own filters do not belong in it.
        <a href={recordPath("/users", actor.id)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          {actor.id}
        </a>
      ) : (
        <code className="text-xs">{actor.id}</code>
      )}
    </span>
  );
}

function OutcomeBadge(props: { readonly outcome: string }): ReactNode {
  const t = useT();
  return (
    <Badge variant={props.outcome === "denied" ? "destructive" : "default"}>
      {(outcomes as readonly string[]).includes(props.outcome)
        ? t(`audit.outcome.${props.outcome}`)
        : props.outcome}
    </Badge>
  );
}

function KindLabel(props: { readonly kind: string }): ReactNode {
  const t = useT();
  return (
    <>{(kinds as readonly string[]).includes(props.kind) ? t(`audit.kind.${props.kind}`) : props.kind}</>
  );
}

/** The audit log of the tenant, newest first, with its filters in the address, and one entry (`/audit-logs/<id>`) with its change set. Read-only. */
export function AuditPage(): ReactNode {
  const t = useT();
  const moment = useMoment();
  const client = useClient();
  const [filters, setFilters] = useSearchState(empty);
  const [selected, setSelected] = useSelectedRecord("/audit-logs");
  const filtered = Object.values(filters).some((value) => value.trim() !== "");
  const from = filters.from === "" ? undefined : isoOf(filters.from);
  const to = filters.to === "" ? undefined : isoOf(filters.to, true);
  const filter: Record<string, string> = {
    ...(from === undefined ? {} : { "occurredAt[gte]": from }),
    ...(to === undefined ? {} : { "occurredAt[lte]": to }),
    ...(filters.outcome === "" ? {} : { outcome: filters.outcome }),
    ...(filters.kind === "" ? {} : { kind: filters.kind }),
    ...(filters.operation.trim() === "" ? {} : { operation: filters.operation.trim() }),
    ...(filters.resourceType.trim() === "" ? {} : { "resource.type": filters.resourceType.trim() }),
    ...(filters.resourceId.trim() === "" ? {} : { "resource.id": filters.resourceId.trim() }),
    ...(filters.actorId.trim() === "" ? {} : { "actor.id": filters.actorId.trim() }),
    ...(filters.traceId.trim() === "" ? {} : { traceId: filters.traceId.trim() }),
  };
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/audit-logs", {
        query: { limit: 25, ...(cursor === undefined ? {} : { cursor }) },
        filter,
        signal,
      }),
    // The filter object is new on every render; its content is what matters.
    [client, JSON.stringify(filter)],
  );
  const text = (name: keyof typeof empty, label: string): ReactNode => (
    <Input
      aria-label={label}
      placeholder={label}
      className="max-w-48"
      value={filters[name]}
      onChange={(event) => {
        setFilters({ [name]: event.target.value });
      }}
    />
  );
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle as="h1">{t("audit.title")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{t("audit.help")}</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm">
              {t("audit.filter.from")}
              <Input
                type="datetime-local"
                className="max-w-56"
                value={filters.from}
                onChange={(event) => {
                  setFilters({ from: event.target.value });
                }}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {t("audit.filter.to")}
              <Input
                type="datetime-local"
                className="max-w-56"
                value={filters.to}
                onChange={(event) => {
                  setFilters({ to: event.target.value });
                }}
              />
            </label>
            <Select
              aria-label={t("audit.filter.outcome")}
              className="max-w-40"
              value={filters.outcome}
              onChange={(event) => {
                setFilters({ outcome: event.target.value });
              }}
            >
              <option value="">{`${t("audit.filter.outcome")}: ${t("audit.filter.any")}`}</option>
              {outcomes.map((value) => (
                <option key={value} value={value}>
                  {t(`audit.outcome.${value}`)}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t("audit.filter.kind")}
              className="max-w-40"
              value={filters.kind}
              onChange={(event) => {
                setFilters({ kind: event.target.value });
              }}
            >
              <option value="">{`${t("audit.filter.kind")}: ${t("audit.filter.any")}`}</option>
              {kinds.map((value) => (
                <option key={value} value={value}>
                  {t(`audit.kind.${value}`)}
                </option>
              ))}
            </Select>
            {text("operation", t("audit.filter.operation"))}
            {text("resourceType", t("audit.filter.resourceType"))}
            {text("resourceId", t("audit.filter.resourceId"))}
            {text("actorId", t("audit.filter.actorId"))}
            {text("traceId", t("audit.filter.traceId"))}
            {filtered ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setFilters(empty);
                }}
              >
                {t("audit.filter.clear")}
              </Button>
            ) : null}
          </div>
          {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("audit.field.occurredAt")}</TableHead>
                <TableHead>{t("audit.field.actor")}</TableHead>
                <TableHead>{t("audit.field.kind")}</TableHead>
                <TableHead>{t("audit.field.outcome")}</TableHead>
                <TableHead>{t("audit.field.operation")}</TableHead>
                <TableHead>{t("audit.field.resource")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((item) => {
                const entry = asEntry(item);
                return (
                  <TableRow key={entry.id} aria-selected={entry.id === selected}>
                    <TableCell>
                      <RecordLink
                        base="/audit-logs"
                        id={entry.id}
                        className={buttonVariants({ variant: "ghost", size: "sm" })}
                        onSelect={() => {
                          setSelected(entry.id);
                        }}
                      >
                        {moment(entry.occurredAt)}
                      </RecordLink>
                    </TableCell>
                    <TableCell>
                      <Actor actor={entry.actor} />
                    </TableCell>
                    <TableCell>
                      <KindLabel kind={entry.kind} />
                    </TableCell>
                    <TableCell>
                      <OutcomeBadge outcome={entry.outcome} />
                    </TableCell>
                    <TableCell>{entry.operation ?? entry.action ?? ""}</TableCell>
                    <TableCell>{entry.resource?.type ?? ""}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {list.loading && list.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
          {!list.loading && list.items.length === 0 && list.problem === undefined ? (
            <EmptyState>{t(filtered ? "audit.empty" : "audit.none")}</EmptyState>
          ) : null}
          <LoadMore
            hasMore={list.hasMore}
            loading={list.loading}
            onMore={list.more}
            label={t("audit.more")}
            loadingLabel={t("shell.loading")}
          />
        </CardContent>
      </Card>
      {selected === undefined ? null : (
        <AuditDetail
          key={selected}
          id={selected}
          onClose={() => {
            setSelected(undefined);
          }}
        />
      )}
    </div>
  );
}

function Field(props: { readonly label: string; readonly children: ReactNode }): ReactNode {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{props.label}</dt>
      <dd className="break-all text-sm">{props.children}</dd>
    </div>
  );
}

function AuditDetail(props: { readonly id: string; readonly onClose: () => void }): ReactNode {
  const t = useT();
  const moment = useMoment();
  const client = useClient();
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/audit-logs/{id}", { path: { id: props.id }, signal }),
    [client, props.id],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const entry: AuditEntry = asEntry(result.value);
  const changes = entry.changes ?? [];
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle as="h2">
          {t("audit.detail.title")} <OutcomeBadge outcome={entry.outcome} />
        </CardTitle>
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("audit.close")}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid gap-3 sm:grid-cols-2">
          <Field label={t("audit.field.occurredAt")}>{moment(entry.occurredAt)}</Field>
          <Field label={t("audit.field.actor")}>
            <Actor actor={entry.actor} />
          </Field>
          {entry.onBehalfOf === undefined ? null : (
            <Field label={t("audit.field.onBehalfOf")}>
              <Actor actor={entry.onBehalfOf} />
            </Field>
          )}
          <Field label={t("audit.field.kind")}>
            <KindLabel kind={entry.kind} />
          </Field>
          <Field label={t("audit.field.operation")}>{entry.operation ?? entry.action ?? ""}</Field>
          <Field label={t("audit.field.resource")}>
            {entry.resource === undefined
              ? ""
              : `${entry.resource.type ?? ""} ${entry.resource.id ?? ""}`.trim()}
          </Field>
          <Field label={t("audit.field.traceId")}>
            <code>{entry.traceId}</code>
          </Field>
          <Field label={t("audit.field.tenantId")}>{entry.tenantId ?? ""}</Field>
          <Field label={t("audit.field.entryId")}>{entry.id}</Field>
        </dl>
        {entry.suppressed === undefined || entry.suppressed === 0 ? null : (
          <p className="text-sm text-muted-foreground">
            {t("audit.suppressed", { count: entry.suppressed })}
          </p>
        )}
        <h3 className="text-sm font-semibold">{t("audit.changes.title")}</h3>
        {changes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("audit.changes.none")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("audit.changes.path")}</TableHead>
                <TableHead>{t("audit.changes.old")}</TableHead>
                <TableHead>{t("audit.changes.new")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {changes.map((change) => (
                <TableRow key={change.path}>
                  <TableCell>
                    <code>{change.path}</code>
                  </TableCell>
                  {change.redacted === true ? (
                    <TableCell colSpan={2} className="text-muted-foreground">
                      {t("audit.changes.redacted")}
                    </TableCell>
                  ) : (
                    <>
                      <TableCell>{change.old === undefined ? "" : show(change.old)}</TableCell>
                      <TableCell>
                        {change.new === undefined ? t("audit.changes.empty") : show(change.new)}
                      </TableCell>
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {entry.changesTruncated === true ? (
          <p className="text-sm text-muted-foreground">{t("audit.changes.truncated")}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
