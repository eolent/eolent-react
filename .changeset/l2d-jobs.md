---
"@eolent/jobs": minor
"@eolent/shell": patch
---

The open job is a `RecordSection` (record page plan, L2d), for the tenant's and the host's jobs: _Paused_ beside the name, _Run now_, _Pause_ and _Resume_ in the header, the runs as a related part. A refused action is an error toast, and what pausing and resuming do is said in their toasts instead of beside the buttons; the texts `jobs.close` and `jobs.action.*.help` are gone. In `@eolent/shell`, each action of a `RecordSection` has an idempotency key of its own, kept for a retry after a failure and renewed after a success: before, a second press after a success sent the key of the first, so the backend answered with the first result and did nothing.
