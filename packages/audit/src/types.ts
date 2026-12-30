import type { paths } from "@eolent/api-client";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;

/** The page of the audit log (`GET /api/v1/audit-logs`). */
export type AuditPage = JsonBody<paths["/api/v1/audit-logs"]["get"]>;

/** One property of an entry's change set: its path, the old and the new value, or `redacted` when the value is secret and was not recorded (spec/audit.md section 2). */
export interface AuditChange {
  readonly path: string;
  readonly old?: unknown;
  readonly new?: unknown;
  readonly redacted?: boolean;
}

/** A person or a system that acted: `type` is `user`, `agent`, `system` or `host`, and `id` names it when it has an id. */
export interface AuditActor {
  readonly type?: string;
  readonly id?: string;
  readonly level?: string;
}

/** The record an entry is about. */
export interface AuditResource {
  readonly type?: string;
  readonly id?: string;
}

/**
 * An audit entry as the screens read it. The description types `actor`, `resource` and `changes` as free objects (the contract, `spec/audit-entry.schema.json`, is the authority), so the screens read
 * them through these shapes and treat every property as optional.
 */
export interface AuditEntry {
  readonly id: string;
  readonly occurredAt: string;
  readonly tenantId: string | null;
  readonly actor: AuditActor;
  readonly onBehalfOf?: AuditActor;
  readonly kind: string;
  readonly outcome: string;
  readonly operation?: string;
  readonly action?: string;
  readonly resource?: AuditResource;
  readonly changes?: readonly AuditChange[];
  readonly changesTruncated?: boolean;
  readonly suppressed?: number;
  /** Only on the `action` entry of an import: the number of records created (spec/import.md section 6). */
  readonly count?: number;
  readonly traceId: string;
}

/** The entry of a page item or of `GET /api/v1/audit-logs/{id}`, read as an {@link AuditEntry}. */
export const asEntry = (item: object): AuditEntry => item as unknown as AuditEntry;
