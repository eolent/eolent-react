---
"@eolent/jobs": minor
"@eolent/api-client": minor
---

Queued jobs (spec/jobs.md section 9). The runs of a queued job show the key of each entry; a caller the backend says may run entries again (`canRetry`) can run a failed one again, or all failed ones; a queued job can be paused. The API client has the two new operations and the new properties (`queue`, `canRetry`, `key`, the trigger `queue`).
