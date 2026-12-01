---
"@eolent/shell": minor
"@eolent/ui": minor
---

Forms show a refusal where the user is looking: `Fields` focuses the first field the backend refused (scrolling it into view in a long dialog) and marks required fields with an asterisk (`FormField` gets a `required` prop); `ProblemAlert` scrolls into view when it appears and has a "Copy reference" button for the trace id (`shell.error.copy`, `shell.error.copied`).
