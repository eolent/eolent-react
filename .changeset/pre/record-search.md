---
"@eolent/core": minor
"@eolent/shell": minor
---

The "Go to" palette finds records: a module registers searches (`ModuleRegistration.search`, `SearchDefinition` with a `useSearch` hook; `registry.searches(access)`), and the palette runs them after two characters, with a short delay, and lists the results after the pages. Companies, people and invoices (by document number) are searched.
