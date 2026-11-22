---
"@eolent/shell": minor
---

First version of the admin shell: `Shell` (header with the user, menu built from the module registry for what the caller may see, the page of the current path with an access check, not-found, no-access and loading states), `ErrorBoundary` and `ProblemAlert` (problem details with the trace id), and the translator for ICU messages (`createTranslator`, `loadTranslator`, `I18nProvider`, `useT`) over intl-messageformat.
