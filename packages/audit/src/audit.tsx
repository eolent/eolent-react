import { useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { usePermission } from "@eolent/core/react";
import {
  ProblemAlert,
  RecordLink,
  recordPath,
  useCulture,
  useGridQuery,
  useSelectedRecord,
  useT,
} from "@eolent/shell";
import { useList, useResource } from "@eolent/shell/data";
import type { FilterableProperties, SortableProperties } from "@eolent/api-client";
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataGrid,
  EmptyState,
  LoadMore,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useClient } from "./client.tsx";
import { asEntry } from "./types.ts";
import type { AuditActor, AuditEntry } from "./types.ts";

const outcomes = ["succeeded", "denied"] as const;
const kinds = ["create", "update", "delete", "restore", "action", "read", "tenantSwitch"] as const;

type AuditPath = "/api/v1/audit-logs";
// What the list declares (x-eolent-sortable and x-eolent-filterable): the grid offers a control for these and the address keeps only these.
const sortable: readonly SortableProperties[AuditPath][] = ["occurredAt"];
const filterable: readonly FilterableProperties[AuditPath][] = [
  "occurredAt",
  "actor.id",
  "kind",
  "outcome",
  "operation",
  "resource.type",
  "resource.id",
  "traceId",
];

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
  return useMemo(
    () => (iso: string) => {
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

/** The filters of the grid as the API takes them: the bounds of the time range as instants, a text trimmed, and nothing for an empty one. */
function apiFilterOf(values: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const filter: Record<string, string> = {};
  for (const [key, raw] of Object.entries(values)) {
    const value = (raw ?? "").trim();
    if (value === "") {
      continue;
    }
    if (key === "occurredAt[gte]" || key === "occurredAt[lte]") {
      const instant = isoOf(value, key === "occurredAt[lte]");
      if (instant !== undefined) {
        filter[key] = instant;
      }
    } else {
      filter[key] = value;
    }
  }
  return filter;
}

/** The audit log of the tenant, a grid sorted by time (newest first) with a filter in the header of each column kept in the address, and one entry (`/audit-logs/<id>`) with its change set. Read-only. */
export function AuditPage(): ReactNode {
  const t = useT();
  const moment = useMoment();
  const client = useClient();
  const grid = useGridQuery<SortableProperties[AuditPath], FilterableProperties[AuditPath]>({
    sortable,
    filterable,
    defaultSort: ["-occurredAt"],
  });
  const [selected, setSelected] = useSelectedRecord("/audit-logs");
  // The columns are built once per language, so they call the latest setter (it follows the address) through a ref.
  const select = useRef(setSelected);
  select.current = setSelected;
  const filter = apiFilterOf(grid.apiFilter);
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/audit-logs", {
        query: { limit: 25, ...(cursor === undefined ? {} : { cursor }) },
        sort: grid.apiSort,
        filter,
        signal,
      }),
    // A new sort or filter starts again from the first page: the key is their content.
    [client, grid.key],
  );
  const columns = useMemo<readonly GridColumn<AuditEntry>[]>(
    () => [
      {
        id: "occurredAt",
        header: t("audit.field.occurredAt"),
        sortable: true,
        hideable: false,
        filter: { kind: "range", type: "datetime" },
        cell: (entry) => (
          <RecordLink
            base="/audit-logs"
            id={entry.id}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            onSelect={() => {
              select.current(entry.id);
            }}
          >
            {moment(entry.occurredAt)}
          </RecordLink>
        ),
      },
      {
        id: "actor.id",
        header: t("audit.field.actor"),
        filter: { kind: "text" },
        cell: (entry) => <Actor actor={entry.actor} />,
      },
      {
        id: "kind",
        header: t("audit.field.kind"),
        filter: {
          kind: "select",
          options: kinds.map((value) => ({ value, label: t(`audit.kind.${value}`) })),
        },
        cell: (entry) => <KindLabel kind={entry.kind} />,
      },
      {
        id: "outcome",
        header: t("audit.field.outcome"),
        filter: {
          kind: "select",
          options: outcomes.map((value) => ({ value, label: t(`audit.outcome.${value}`) })),
        },
        cell: (entry) => <OutcomeBadge outcome={entry.outcome} />,
      },
      {
        id: "operation",
        header: t("audit.field.operation"),
        filter: { kind: "text" },
        cell: (entry) => entry.operation ?? entry.action ?? "",
      },
      {
        id: "resource.type",
        header: t("audit.field.resource"),
        filter: { kind: "text" },
        cell: (entry) => entry.resource?.type ?? "",
      },
      {
        id: "resource.id",
        header: t("audit.field.resourceId"),
        filter: { kind: "text" },
        initiallyHidden: true,
        cell: (entry) => entry.resource?.id ?? "",
      },
      {
        id: "traceId",
        header: t("audit.field.traceId"),
        filter: { kind: "text" },
        initiallyHidden: true,
        cell: (entry) => <code className="text-xs">{entry.traceId}</code>,
      },
    ],
    [t, moment],
  );
  const labels = useMemo(
    () => ({
      filterBy: (header: string) => t("audit.grid.filterBy", { header }),
      from: (header: string) => t("audit.grid.from", { header }),
      to: (header: string) => t("audit.grid.to", { header }),
      any: t("audit.filter.any"),
      columns: t("audit.grid.columns"),
      loading: t("shell.loading"),
    }),
    [t],
  );
  const rows = useMemo(() => list.items.map((item) => asEntry(item)), [list.items]);
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle as="h1">{t("audit.title")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{t("audit.help")}</p>
          {grid.filtered ? (
            <div>
              <Button variant="ghost" onClick={grid.clear}>
                {t("audit.filter.clear")}
              </Button>
            </div>
          ) : null}
          {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
          <DataGrid
            columns={columns}
            rows={rows}
            getRowId={(entry) => entry.id}
            labels={labels}
            sort={grid.sort}
            onSortChange={grid.onSortChange}
            filters={grid.filters}
            onFiltersChange={grid.onFiltersChange}
            selectedId={selected}
            loading={list.loading}
            empty={
              list.problem === undefined ? (
                <EmptyState>{t(grid.filtered ? "audit.empty" : "audit.none")}</EmptyState>
              ) : undefined
            }
          />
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
