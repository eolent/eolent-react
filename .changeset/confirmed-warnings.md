---
"@eolent/api-client": minor
"@eolent/shell": minor
---

Warnings that a person may confirm (hub `spec/warnings.md`): when the backend refuses a request only with warnings, the shell shows them and asks, and the same request is sent again with `Eolent-Confirm`. Forms, deletes and actions need no change. A refusal of rules now shows the messages of its items in toasts, and in the alert of a form or a delete for items that no field shows.
