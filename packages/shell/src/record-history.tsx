import { Badge, Button, Detail, DetailList, EmptyState, Inline, LoadMore, Stack, Text } from "@eolent/ui";
import type { ReactNode } from "react";
import { useList } from "./data.tsx";
import type { Page } from "./data.tsx";
import { RecordValue } from "./forms.tsx";
import type { FieldSpec } from "./forms.tsx";
import { useDateTime, useT } from "./i18n.tsx";
import { ProblemAlert } from "./problem.tsx";

/** Who made a change (hub `spec/history.md`). `name` is missing when the caller may not see it or the person is gone. */
export interface HistoryParty {
  /** `user`, `agent` or `system`. */
  readonly type: string;
  /** A host's description may leave it optional (an actor of the system). */
  readonly id?: string | null | undefined;
  readonly name?: string | null | undefined;
}

/** One changed property of an entry. */
export interface HistoryChange {
  /** The property, as a JSON pointer (`/state`). */
  readonly path: string;
  readonly old?: unknown;
  readonly new?: unknown;
  /** The name the linked record or person has now, when the caller may see it. */
  readonly oldName?: string | null | undefined;
  readonly newName?: string | null | undefined;
  /** The value is not shown: a sensitive or an erased one. */
  readonly redacted?: boolean | null | undefined;
}

/** One entry of the history of a record, as the API answers it. */
export interface HistoryEntry {
  readonly id: string;
  readonly occurredAt: string;
  readonly actor: HistoryParty;
  readonly onBehalfOf?: HistoryParty | null | undefined;
  /** `create`, `update`, `delete`, `restore` or `action`. */
  readonly kind: string;
  readonly action?: string | null | undefined;
  readonly resource?: { readonly type?: string; readonly id?: string | null | undefined } | null | undefined;
  /** Only on the entry of a line of the record. */
  readonly parent?: object | null | undefined;
  readonly changes?: readonly HistoryChange[] | null | undefined;
  readonly changesTruncated?: boolean | null | undefined;
}

/** How the entries of the record's lines are shown. */
export interface HistoryLines {
  /** What one line is called (_Order line_). */
  readonly label: string;
  /** The fields of a line, the computed ones included. */
  readonly fields: readonly FieldSpec[];
  /** The property of a line that holds the id of its record; it says nothing in the history of that record. */
  readonly parentProperty: string;
}

/** The props of `RecordHistory`. */
export interface RecordHistoryProps {
  /** One page of the history, from the cursor of the page before it. */
  readonly list: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<HistoryEntry>>;
  /** The fields of the record, as its page shows them: they give a changed property its label and its value the same look. A property that no field names is shown under its own name. */
  readonly fields: readonly FieldSpec[];
  /** How the entries of the record's lines are shown; left out for a record without lines. */
  readonly lines?: HistoryLines;
}

// What every record has and nobody typed: an id, when it was made and the marks of a soft delete (the entry's kind says those).
const bookkeeping = new Set([
  "id",
  "createdAt",
  "isDeleted",
  "deletedAt",
  "deletedBy",
  "version",
  "tenantId",
]);

const kinds = ["create", "update", "delete", "restore"] as const;

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === "";
}

/**
 * The history of one record (hub `spec/history.md`): who changed it, when, and what, newest first. It is a related part of a `RecordSection` and needs the permission `ReadHistory` of the record;
 * it knows no path: the page gives it the call, typed from its own description. The history is read from the audit log, so the newest change can be late (_Reload_) and it goes back only as far as the log is kept.
 */
export function RecordHistory(props: RecordHistoryProps): ReactNode {
  const t = useT();
  const dateTime = useDateTime();
  const { list } = props;
  // The first call of the mount is kept: a page builds `list` afresh each time, and a new function must not reload the list.
  const history = useList<HistoryEntry>(list, []);

  const who = (party: HistoryParty): string => {
    if (typeof party.name === "string" && party.name !== "") {
      return party.name;
    }
    const key =
      party.type === "user" || party.type === "agent" || party.type === "system" ? party.type : "user";
    return t(`shell.history.unnamed.${key}`, { id: party.id ?? "–" });
  };

  const value = (
    spec: FieldSpec | undefined,
    name: string,
    change: HistoryChange,
    side: "old" | "new",
    all: readonly HistoryChange[],
  ): ReactNode => {
    const raw = change[side];
    const given = side === "old" ? change.oldName : change.newName;
    if (isEmpty(raw)) {
      return (
        <Text as="span" tone="muted">
          {t("shell.history.noValue")}
        </Text>
      );
    }
    if (typeof given === "string" && given !== "") {
      return given;
    }
    // A link to a record or a person whose name is not given: said so, with the id.
    if (spec?.labelField !== undefined) {
      const key = name.endsWith("UserId") ? "shell.history.unnamed.user" : "shell.history.unnamed.record";
      return t(key, { id: textOf(raw) });
    }
    if (spec === undefined) {
      return textOf(raw);
    }
    // The other values of the same side are given too: an amount may take its currency from one of them.
    const record = Object.fromEntries(all.map((other) => [other.path.slice(1), other[side]]));
    return <RecordValue spec={spec} record={{ ...record, [spec.name]: raw }} />;
  };

  const changeOf = (entry: HistoryEntry, change: HistoryChange, fields: readonly FieldSpec[]): ReactNode => {
    const name = change.path.slice(1);
    const spec = fields.find((candidate) => candidate.name === name);
    const all = entry.changes ?? [];
    return (
      <Detail key={change.path} label={spec?.label ?? name}>
        {/* A secret is not shown here either, also where the server did not redact it. */}
        {change.redacted === true || spec?.secret === true ? (
          <Text as="span" tone="muted">
            {t("shell.history.hidden")}
          </Text>
        ) : (
          <>
            {entry.kind === "create" ? null : (
              <>
                {value(spec, name, change, "old", all)}{" "}
                <Text as="span" tone="muted" role="img" aria-label={t("shell.history.changedTo")}>
                  →
                </Text>{" "}
              </>
            )}
            {value(spec, name, change, "new", all)}
          </>
        )}
      </Detail>
    );
  };

  const entryOf = (entry: HistoryEntry): ReactNode => {
    const line = entry.parent !== undefined && entry.parent !== null ? props.lines : undefined;
    const fields = line === undefined ? props.fields : line.fields;
    const changes = (entry.changes ?? []).filter((change) => {
      const name = change.path.slice(1);
      return (
        fields.some((spec) => spec.name === name) || !(bookkeeping.has(name) || name === line?.parentProperty)
      );
    });
    const known = kinds.find((kind) => kind === entry.kind);
    const kind =
      known === undefined
        ? t("shell.history.kind.action", { action: entry.action ?? entry.kind })
        : line !== undefined && (known === "create" || known === "delete")
          ? t(`shell.history.kind.line.${known}`)
          : t(`shell.history.kind.${known}`);
    return (
      <li key={entry.id}>
        <Stack gap="sm" separated>
          <Inline gap="md" wrap>
            <Badge variant="secondary">{line === undefined ? kind : `${line.label}: ${kind}`}</Badge>
            <Text as="span" size="sm" weight="medium">
              {who(entry.actor)}
            </Text>
            {entry.onBehalfOf === undefined || entry.onBehalfOf === null ? null : (
              <Text as="span" size="sm">
                {t("shell.history.onBehalfOf", { name: who(entry.onBehalfOf) })}
              </Text>
            )}
            <Text as="span" size="sm" tone="muted">
              <time dateTime={entry.occurredAt}>{dateTime(entry.occurredAt)}</time>
            </Text>
          </Inline>
          {changes.length === 0 ? null : (
            <DetailList columns={1}>{changes.map((change) => changeOf(entry, change, fields))}</DetailList>
          )}
          {entry.changesTruncated === true ? (
            <Text size="sm" tone="muted">
              {t("shell.history.truncated")}
            </Text>
          ) : null}
        </Stack>
      </li>
    );
  };

  return (
    <Stack gap="md">
      <Inline gap="md" wrap>
        <Text as="span" size="sm" tone="muted">
          {t("shell.history.note")}
        </Text>
        <Button variant="outline" size="sm" disabled={history.loading} onClick={history.reload}>
          {t("shell.history.reload")}
        </Button>
      </Inline>
      {history.problem !== undefined && <ProblemAlert problem={history.problem} onRetry={history.reload} />}
      {history.items.length === 0 ? (
        history.loading ? (
          <Text size="sm" tone="muted" role="status">
            {t("shell.loading")}
          </Text>
        ) : history.problem === undefined ? (
          <EmptyState>{t("shell.history.empty")}</EmptyState>
        ) : null
      ) : (
        <Stack as="ol" gap="lg">
          {history.items.map(entryOf)}
        </Stack>
      )}
      <LoadMore
        hasMore={history.hasMore}
        loading={history.loading}
        onMore={history.more}
        label={t("shell.list.more")}
        loadingLabel={t("shell.loading")}
      />
    </Stack>
  );
}

function textOf(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  return typeof value === "number" || typeof value === "boolean" ? value.toString() : JSON.stringify(value);
}
