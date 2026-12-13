---
"@eolent/api-client": patch
---

The description of the platform no longer lists as required a response property that a server leaves out when it has no value (hub `spec/api-conventions.md` section 4): the settings `value` and `updatedAt`, a job run's `tenantId`, `startedBy`, `startedAt`, `finishedAt`, `nextAttemptAt`, `error` and `traceparent`, a job's `displayName`, `description`, `schedule`, `nextOccurrenceAt` and `calendar`, a webhook delivery's `lastAttemptAt`, `nextAttemptAt`, `lastStatus` and `lastError`, and the group-mapping report's `tenantsWithoutRole`, `lastSeenAt`, `lastAllowedAt` and `externalGrants`. They keep `null` in their type. In the generated types they become optional (`startedAt?: string | null`): code that read one without a guard needs one. The answers of the servers did not change.
