---
"@eolent/ui": minor
"@eolent/shell": minor
---

A refusal of a page action can show as an error toast instead of in the page (list page plan L1b). `Toast` of `@eolent/ui` takes `tone="error"` (a contract change: the README, the contract tests and the plain proof kit have it). In `@eolent/shell`, `useToast().problem(refusal)` shows the problem's title, detail and trace id with a copy button; it stays until closed, has `role="alert"`, and outlasts every older success or info toast; only when three refusals are open does the oldest refusal make room (the newest toast is always shown). `notify` takes only `success` or `info` (`NoticeTone`). `useChange().run(call, { failure: "toast" })` sends a refusal there, keeping a `412` and field errors in `problem`. `ProblemAlert` and the toast show the generic title for a title that is its own key (`<code>.Title`), which a backend sends when it has no message for the code.
