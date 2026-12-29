import { useCallback, useMemo } from "react";
import type { ReactNode } from "react";
import { usePermission } from "@eolent/core/react";
import {
  ListPage,
  RecordLink,
  RecordSection,
  pageParameters,
  recordPath,
  useCulture,
  useT,
} from "@eolent/shell";
import type { FieldSpec } from "@eolent/shell/forms";
import type { FilterableProperties, SortableProperties } from "@eolent/api-client";
import {
  Badge,
  Code,
  Link,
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
  const culture = useCulture();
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
        value: (entry) =>
          entry.actor.id ??
          (entry.actor.type === undefined || entry.actor.type === "system"
            ? t("audit.actor.system")
            : entry.actor.type),
      },
      {
        id: "kind",
        header: t("audit.field.kind"),
        filter: {
          kind: "select",
          options: kinds.map((value) => ({ value, label: t(`audit.kind.${value}`) })),
        },
        cell: (entry) => <KindLabel kind={entry.kind} />,
        value: (entry) =>
          (kinds as readonly string[]).includes(entry.kind) ? t(`audit.kind.${entry.kind}`) : entry.kind,
      },
      {
        id: "outcome",
        header: t("audit.field.outcome"),
        filter: {
          kind: "select",
          options: outcomes.map((value) => ({ value, label: t(`audit.outcome.${value}`) })),
        },
        cell: (entry) => <OutcomeBadge outcome={entry.outcome} />,
        value: (entry) =>
          (outcomes as readonly string[]).includes(entry.outcome)
            ? t(`audit.outcome.${entry.outcome}`)
            : entry.outcome,
      },
      {
        id: "operation",
        header: t("audit.field.operation"),
        filter: { kind: "text" },
        // An import says how many records it created.
        cell: (entry) =>
          `${entry.operation ?? entry.action ?? ""}${entry.count === undefined ? "" : ` (${new Intl.NumberFormat(culture).format(entry.count)})`}`,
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
    [t, moment, culture],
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
          query: pageParameters(query, 25),
          sort: query.sort,
          filter: apiFilterOf(query.filter),
          signal,
        });
        return {
          items: page.items.map((item) => asEntry(item)),
          nextCursor: page.nextCursor,
          totalCount: page.totalCount,
        };
      }}
      columns={columns}
      getRowId={(entry) => entry.id}
      empty={{ none: t("audit.none"), noMatch: t("audit.empty") }}
      detail={(id, close) => <AuditDetail id={id} onClose={close} />}
    />
  );
}

/** An entry with what the API nests or leaves out as plain properties, which the fields of a `RecordSection` name. */
interface EntryRecord extends AuditEntry {
  readonly operationName: string | undefined;
  readonly resourceType: string | undefined;
  readonly resourceId: string | undefined;
  readonly actorName: string;
  readonly onBehalfOfName: string | undefined;
}

/**
 * The fields of an entry. An actor is shown by its id, a user's as a link to the user's page when the viewer may read users, with the kind of actor under it; an actor without an id by its kind. _On behalf of_ is there only when someone acted
 * for another.
 */
function useEntryFields(): (entry: EntryRecord) => readonly FieldSpec[] {
  const t = useT();
  const mayReadUsers = usePermission("Identity.Users.Read");
  return useCallback(
    (entry: EntryRecord): readonly FieldSpec[] => {
      const actor = (name: string, label: string, who: AuditActor): FieldSpec => {
        const base = { name, label, readOnly: true, help: who.id === undefined ? undefined : who.type };
        return who.id === undefined
          ? base
          : who.type === "user" && mayReadUsers
            ? { ...base, display: "record", recordBase: "/users" }
            : { ...base, display: "code" };
      };
      return [
        {
          name: "outcome",
          label: t("audit.field.outcome"),
          display: "badge",
          readOnly: true,
          tones: { succeeded: "default", denied: "destructive" },
          options: outcomes.map((value) => ({ value, label: t(`audit.outcome.${value}`) })),
        },
        { name: "occurredAt", label: t("audit.field.occurredAt"), display: "datetime", readOnly: true },
        actor("actorName", t("audit.field.actor"), entry.actor),
        ...(entry.onBehalfOf === undefined
          ? []
          : [actor("onBehalfOfName", t("audit.field.onBehalfOf"), entry.onBehalfOf)]),
        {
          name: "kind",
          label: t("audit.field.kind"),
          readOnly: true,
          options: kinds.map((value) => ({ value, label: t(`audit.kind.${value}`) })),
        },
        { name: "operationName", label: t("audit.field.operation"), readOnly: true },
        { name: "resourceType", label: t("audit.field.resource"), readOnly: true },
        { name: "resourceId", label: t("audit.field.resourceId"), display: "code", readOnly: true },
        ...(entry.count === undefined
          ? []
          : [{ name: "count", label: t("audit.field.count"), display: "number" as const, readOnly: true }]),
        { name: "traceId", label: t("audit.field.traceId"), display: "code", readOnly: true },
        { name: "tenantId", label: t("audit.field.tenantId"), display: "code", readOnly: true },
        { name: "id", label: t("audit.field.entryId"), display: "code", readOnly: true },
      ];
    },
    [t, mayReadUsers],
  );
}

function AuditDetail(props: { readonly id: string; readonly onClose: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const fields = useEntryFields();
  const nameOf = (actor: AuditActor): string =>
    actor.id ?? (actor.type === "system" || actor.type === undefined ? t("audit.actor.system") : actor.type);
  return (
    <RecordSection<EntryRecord>
      load={async (signal) => {
        const entry = asEntry(
          await client.get("/api/v1/audit-logs/{id}", { path: { id: props.id }, signal }),
        );
        return {
          ...entry,
          operationName: entry.operation ?? entry.action,
          resourceType: entry.resource?.type,
          resourceId: entry.resource?.id,
          actorName: nameOf(entry.actor),
          onBehalfOfName: entry.onBehalfOf === undefined ? undefined : nameOf(entry.onBehalfOf),
        };
      }}
      title={() => t("audit.detail.title")}
      fields={fields}
      stateField="outcome"
      related={[
        {
          id: "changes",
          title: t("audit.changes.title"),
          permission: "Audit.AuditLogs.Read",
          render: (entry) => <Changes entry={entry} />,
        },
      ]}
      onClose={props.onClose}
    />
  );
}

/** The change set of an entry: each property with its old and new value, or the note that the value was not recorded. */
function Changes(props: { readonly entry: AuditEntry }): ReactNode {
  const t = useT();
  const { entry } = props;
  const changes = entry.changes ?? [];
  return (
    <Stack>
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
      {entry.suppressed === undefined || entry.suppressed === 0 ? null : (
        <Text size="base" tone="muted">
          {t("audit.suppressed", { count: entry.suppressed })}
        </Text>
      )}
    </Stack>
  );
}
