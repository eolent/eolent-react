import { useCallback, useMemo } from "react";
import type { ReactNode } from "react";
import { usePermission } from "@eolent/core/react";
import { ListPage, ProblemAlert, RecordLink, recordPath, useCulture, useT } from "@eolent/shell";
import { useResource } from "@eolent/shell/data";
import type { FilterableProperties, SortableProperties } from "@eolent/api-client";
import {
  Badge,
  Button,
  Code,
  Detail,
  DetailList,
  Heading,
  Link,
  Section,
  Spinner,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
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
      <Text as="span">
        {actor.type === "system" || actor.type === undefined ? t("audit.actor.system") : actor.type}
      </Text>
    );
  }
  return (
    <Stack direction="horizontal" gap="xs" align="center" wrap>
      <Text as="span" size="sm" caps tone="muted">
        {actor.type}
      </Text>
      {actor.type === "user" && mayReadUsers ? (
        // A plain link to the user's page (the address of a record is `/users/<id>`): the audit page's own filters do not belong in it.
        <Link href={recordPath("/users", actor.id)} variant="ghost" size="sm">
          {actor.id}
        </Link>
      ) : (
        <Code size="sm">{actor.id}</Code>
      )}
    </Stack>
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
  const columns = useCallback(
    (open: (id: string) => void): readonly GridColumn<AuditEntry>[] => [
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
            variant="ghost"
            size="sm"
            onSelect={() => {
              open(entry.id);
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
        cell: (entry) => <Code size="sm">{entry.traceId}</Code>,
      },
    ],
    [t, moment],
  );
  return (
    <ListPage<AuditEntry, SortableProperties[AuditPath], FilterableProperties[AuditPath]>
      title={t("audit.title")}
      description={t("audit.help")}
      sortable={sortable}
      filterable={filterable}
      defaultSort={["-occurredAt"]}
      base="/audit-logs"
      deps={[client]}
      load={async (query, signal) => {
        const page = await client.get("/api/v1/audit-logs", {
          query: { limit: 25, ...(query.cursor === undefined ? {} : { cursor: query.cursor }) },
          sort: query.sort,
          filter: apiFilterOf(query.filter),
          signal,
        });
        return { items: page.items.map((item) => asEntry(item)), nextCursor: page.nextCursor };
      }}
      columns={columns}
      getRowId={(entry) => entry.id}
      empty={{ none: t("audit.none"), noMatch: t("audit.empty") }}
      detail={(id, close) => <AuditDetail id={id} onClose={close} />}
    />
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
    <Section
      title={
        <>
          {t("audit.detail.title")} <OutcomeBadge outcome={entry.outcome} />
        </>
      }
      actions={
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("audit.close")}
        </Button>
      }
    >
      <DetailList columns={{ sm: 2 }} gap="md">
        <Detail label={t("audit.field.occurredAt")}>{moment(entry.occurredAt)}</Detail>
        <Detail label={t("audit.field.actor")}>
          <Actor actor={entry.actor} />
        </Detail>
        {entry.onBehalfOf === undefined ? null : (
          <Detail label={t("audit.field.onBehalfOf")}>
            <Actor actor={entry.onBehalfOf} />
          </Detail>
        )}
        <Detail label={t("audit.field.kind")}>
          <KindLabel kind={entry.kind} />
        </Detail>
        <Detail label={t("audit.field.operation")}>{entry.operation ?? entry.action ?? ""}</Detail>
        <Detail label={t("audit.field.resource")}>
          {entry.resource === undefined
            ? ""
            : `${entry.resource.type ?? ""} ${entry.resource.id ?? ""}`.trim()}
        </Detail>
        <Detail label={t("audit.field.traceId")}>
          <Code>{entry.traceId}</Code>
        </Detail>
        <Detail label={t("audit.field.tenantId")}>{entry.tenantId ?? ""}</Detail>
        <Detail label={t("audit.field.entryId")}>{entry.id}</Detail>
      </DetailList>
      {entry.suppressed === undefined || entry.suppressed === 0 ? null : (
        <Text size="base" tone="muted">
          {t("audit.suppressed", { count: entry.suppressed })}
        </Text>
      )}
      <Heading level={3} size="base" weight="semibold">
        {t("audit.changes.title")}
      </Heading>
      {changes.length === 0 ? (
        <Text size="base" tone="muted">
          {t("audit.changes.none")}
        </Text>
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
                  <Code>{change.path}</Code>
                </TableCell>
                {change.redacted === true ? (
                  <TableCell colSpan={2}>
                    <Text as="span" tone="muted">
                      {t("audit.changes.redacted")}
                    </Text>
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
        <Text size="base" tone="muted">
          {t("audit.changes.truncated")}
        </Text>
      ) : null}
    </Section>
  );
}
